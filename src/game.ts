// The Middle Scoop: the melon (flesh.ts), the scene (scene.ts), the spoon and one spoonful per drag (spec 3),
// the gags (spec 5), sound and haptics (spec 6), one melon after another (spec 7), the share peak and the
// ?m= gift (spec 9), the portal objects rind and seed (spec 10), and the scripted `?shot=` states for the stills.
// Harness: window.__toy.

import { setupCanvas, runLoop, haptic, type Stage } from './engine/juice'
import { BOWL_A, Melon, N, R_FLESH, RED, rng, type FleshKind, type Pal, type Seed } from './flesh'
import { CX, CY, PLATE_DY, PLATE_R, SIDE_RECT, bakeBackdrop, bakeMelonSide, drawSpoon, plateSeed, poolGlint, type View } from './scene'
import * as sfx from './sfx'
import { act, track } from './analytics'
import { offer } from './share'

type Shot = 'fresh' | 'flesh' | 'dig' | 'juice' | 'middle' | 'bowl' | 'og'

/** a full spoonful in fresh flesh removes about this much (px³); the ball's drawn radius scales with its cube root */
const FULL_VOL = 40000
const FULL_S = 90
const BALL_R = 26
const SPEED_CAP = 520
const LIFT_S = 0.25
const FLY_S = 0.28
const REST = { x: 300, y: 690 }

export interface Callbacks {
  onFirst: () => void
  onLine: (key: string) => void
  onCount: (n: number) => void
  /** the share peak; `dot`: the middle-saved moment (the Share pill shows its dot) */
  onPeak: (data: Record<string, number>, snap: HTMLCanvasElement | null, dot: boolean) => void
  onData: (data: () => Record<string, number>, snap: () => HTMLCanvasElement | null) => void
  /** the melon is a bowl (true) and waits for a tap, or a new one is in (false) */
  onBowl: (on: boolean) => void
}

export interface GameApi {
  dispose: () => void
}

interface ToyHarness {
  ready: boolean
  shot: string
  renderMs: number
  frame: { n: number; sum: number; max: number }
  gone: () => number
  crop?: { x: number; y: number; w: number; h: number }
  stats: () => Record<string, number | string>
}
declare global {
  interface Window {
    __toy?: ToyHarness
  }
}

interface PlateSeed {
  x: number
  y: number
  ang: number
}
interface Flying {
  t: number
  delay: number
  x0: number
  x1: number
  y1: number
  ang: number
  miss: boolean
}

const store = (k: string) => Number(localStorage.getItem(k)) || 0
const bump = (k: string) => {
  try {
    localStorage.setItem(k, String(store(k) + 1))
  } catch {
    /* private mode */
  }
}

export function startGame(canvas: HTMLCanvasElement, cb: Callbacks, gift: 0 | 1 | null): GameApi {
  const q = new URLSearchParams(location.search)
  const shot = (q.get('shot') || '') as Shot | ''
  const seed = Number(q.get('seed')) || 7
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const H: ToyHarness = { ready: false, shot, renderMs: 0, frame: { n: 0, sum: 0, max: 0 }, gone: () => melon.gone(), stats: () => ({}) }
  window.__toy = H

  let view: View = { s: 1, ox: 0, oy: 0, dpr: 1, w: 390, h: 844 }
  let backdrop: HTMLCanvasElement | null = null
  let side: HTMLCanvasElement | null = null
  const { stage, dispose: disposeCanvas } = setupCanvas(canvas, (st: Stage) => {
    view = computeView(st, shot === 'og')
    backdrop = bakeBackdrop(view, seed)
    side = bakeMelonSide(view)
  })
  view = computeView(stage, shot === 'og')
  backdrop ||= bakeBackdrop(view, seed)
  side ||= bakeMelonSide(view)
  const K = Math.max(2, Math.min(4, Math.round(2 * view.s * view.dpr)))
  const melon = new Melon(K, seed)

  // ---------- visit and melon state ----------
  let scoops = 0 // this visit
  let melonN = 0
  let first = false
  let knocks = 0
  let skids = 0
  const plate: PlateSeed[] = []
  const flying: Flying[] = []
  let seedsTold = false
  let peakTaken = false
  let m0 = newMelonState()
  let knockFreq = Math.random() < 0.5 ? 110 : 150
  function newMelonState() {
    return {
      scoops: 0,
      t0: 0,
      midDone: false,
      midSaved: false,
      half: false,
      rind: false,
      bowl: 0 as 0 | 1 | 2, // 1 scraping, 2 a bowl waiting for a tap
      scrapeA: 0,
      missed: false,
      streaks: [] as [number, number, number, number][],
      pits: new Map<number, number>(),
    }
  }
  /** the melon's slide (world px) and its 1 px shiver */
  let slideX = 0
  let slide: { t: number; phase: 'out' | 'in' } | null = null
  let shiver = 0

  // ---------- the spoon ----------
  const sp = {
    on: !!shot,
    fx: 286,
    fy: 572,
    tx: 286,
    ty: 572,
    vx: 0,
    vy: 0,
    down: false,
    dig: false,
    resist: false,
    skid: false,
    biteT: 0,
    biteX: 0,
    biteY: 0,
    s: 0,
    tickS: 0,
    vol: 0,
    full: false,
    seeds: [] as Seed[],
    lift: 0,
    speed: 0,
  }
  let ball: HTMLCanvasElement | null = null
  let ballR = 0
  /** the ball on its way to the mouth */
  let fly: { t: number; x: number; y: number; img: HTMLCanvasElement; n: number } | null = null
  let liftT = -1
  let ripple: { x: number; y: number; t: number } | null = null

  const bowl = () => ({ x: sp.fx - 36 - CX - slideX, y: sp.fy - 64 - CY })
  const overFlesh = (x: number, y: number) => Math.hypot(x, y) < R_FLESH - 2 && melon.thickAt(x, y) > 0.8

  function updateBall(force = false) {
    const R = sp.vol > 0 ? Math.max(10, BALL_R * Math.cbrt(Math.min(1, sp.vol / FULL_VOL))) : 0
    if (R === 0) {
      ball = null
      ballR = 0
      return
    }
    if (force || Math.abs(R - ballR) > 2 || !ball) {
      ballR = R
      ball = melon.ball(R, sp.seeds.length, sp.full ? 1 : 0.4 + 0.6 * Math.min(1, sp.s / FULL_S), scoops + melonN * 97 + 1)
    }
  }

  // ---------- scripted spoonfuls (the same cut as a finger makes) ----------
  function scriptScoop(x0: number, y0: number, x1: number, y1: number, keep = false) {
    melon.begin()
    let vol = 0
    const seeds: Seed[] = []
    const add = (r: { vol: number; seeds: Seed[] }) => {
      vol += r.vol
      seeds.push(...r.seeds)
    }
    add(melon.cut(x0, y0, 8))
    const L = Math.hypot(x1 - x0, y1 - y0)
    let s = 0
    for (let t = 2; t <= L && s < FULL_S; t += 2) {
      s += 2
      add(melon.cut(x0 + ((x1 - x0) * t) / L, y0 + ((y1 - y0) * t) / L, Math.min(24, 8 + 0.2 * s)))
    }
    if (keep) {
      sp.vol = vol
      sp.s = s
      sp.seeds = seeds
      sp.full = s >= FULL_S
    }
    return { vol, seeds, s }
  }

  function rimSpot(r: () => number): PlateSeed {
    // on the rim, the lower half of the plate (nearer the eater)
    const a = Math.PI * (0.12 + 0.76 * r())
    const rr = PLATE_R - 10 + (r() - 0.5) * 6
    return { x: CX + Math.cos(a) * rr, y: CY + PLATE_DY + Math.sin(a) * rr, ang: r() * Math.PI }
  }

  /** `?m=1`: a seeded ring of 12 scoops between 70 and 125 px from the centre; the centre stands. `?m=0`: one pit in the middle */
  function giftMelon(m: 0 | 1) {
    const r = rng(seed * 101 + 7)
    if (m === 0) {
      scriptScoop(-12, -18, 4, 2)
      return
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (r() - 0.5) * 0.35
      const rr = 70 + r() * 55
      const x = Math.cos(a) * rr,
        y = Math.sin(a) * rr
      const ta = a + Math.PI / 2
      scriptScoop(x, y, x + Math.cos(ta) * 30, y + Math.sin(ta) * 30)
    }
  }

  function digToBowl(r: () => number) {
    for (let n = 0; n < 900 && melon.gone() < 0.85; n++) {
      let best = -1,
        bx = 0,
        by = 0
      for (let y = -138; y <= 138; y += 6)
        for (let x = -138; x <= 138; x += 6) {
          if (Math.hypot(x, y) > 138) continue
          const t = melon.thickAt(x, y) + r() * 1.5
          if (t > best) (best = t), (bx = x), (by = y)
        }
      const a = Math.atan2(by, bx)
      melon.begin()
      for (let t = 0; t <= 16; t += 2) melon.cut(bx - Math.cos(a) * t, by - Math.sin(a) * t, 6)
    }
  }

  // ---------- shots ----------
  if (shot) {
    const r = rng(seed * 101 + 7)
    if (shot === 'flesh') {
      scriptScoop(-88, 84, -80, 100)
      scriptScoop(-6, 112, 58, 100)
      sp.on = false
      H.crop = { x: CX - 120, y: CY + 52, w: 210, h: 110 }
    } else if (shot === 'fresh' || shot === 'og') {
      if (shot === 'og') {
        scriptScoop(-70, -20, -50, 10)
        scriptScoop(40, 60, 62, 82)
        sp.fx = CX + 30
        sp.fy = CY + 105
        scriptScoop(-6, 20, -6, 41, true)
        updateBall(true)
      }
    } else if (shot === 'dig') {
      scriptScoop(-62, -40, -28, 2, true)
      sp.fx = -28 + CX + 36
      sp.fy = 2 + CY + 64
      updateBall(true)
    } else if (shot === 'juice') {
      // three deep pits where seeds sit in their walls, one in each lobe; juice in two of them
      const pits: { x: number; y: number }[] = []
      for (let k = 0; k < 3; k++) {
        let best = -1,
          bp = { x: 0, y: 0 }
        for (let y = -110; y <= 110; y += 6)
          for (let x = -110; x <= 110; x += 6) {
            const rr = Math.hypot(x, y)
            if (rr < 55 || rr > 92 || pits.some((p) => Math.hypot(p.x - x, p.y - y) < 85)) continue
            let n = 0
            for (const sd of melon.seeds) {
              const d = Math.hypot(sd.x - x, sd.y - y)
              if (d > 16 && d < 30 && sd.d < 16) n++
            }
            if (n > best) (best = n), (bp = { x, y })
          }
        pits.push(bp)
      }
      for (const p of pits) {
        scriptScoop(p.x - 14, p.y - 22, p.x, p.y)
        scriptScoop(p.x - 4, p.y - 6, p.x + 4, p.y + 6)
      }
      melon.setJuice(() => 4, [pits[0], pits[1]])
      for (let i = 0; i < 4; i++) plate.push(rimSpot(r))
      sp.fx = 330
      sp.fy = 700
    } else if (shot === 'middle') {
      giftMelon(1)
      sp.on = false
    } else if (shot === 'bowl') {
      digToBowl(r)
      melon.scrape(-Math.PI, Math.PI)
      for (let i = 0; i < 9; i++) plate.push(rimSpot(r))
      sp.fx = REST.x + 18
      sp.fy = REST.y
    }
  } else if (gift !== null) {
    giftMelon(gift)
    m0.midDone = true
  }

  // ---------- the gags and the peak ----------
  const middleKept = () => (melon.middle().centre < 4 ? 1 : 0)
  const peakData = () => ({ n: scoops, m: middleKept(), k: plate.length })

  function snapshot(): HTMLCanvasElement | null {
    try {
      const k = view.s * view.dpr
      const w = Math.round(420 * k),
        h = Math.round(430 * k)
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      c.getContext('2d')!.drawImage(canvas, Math.round((view.ox + (CX - 210) * view.s) * view.dpr), Math.round((view.oy + (CY - 205) * view.s) * view.dpr), w, h, 0, 0, w, h)
      return c
    } catch {
      return null
    }
  }
  function peak(dot: boolean, force = false) {
    if (peakTaken && !force) return
    peakTaken = true
    draw()
    cb.onPeak(peakData(), snapshot(), dot)
  }
  cb.onData(peakData, () => {
    draw()
    return snapshot()
  })

  function afterScoop(biteX: number, biteY: number) {
    const st = m0
    const mid = melon.middle()
    if (!st.midDone) {
      if (st.scoops === 1 && Math.hypot(biteX, biteY) < 38) {
        st.midDone = true
        cb.onLine('scoop_mid_first')
        track('mid', { how: 'first' })
        peak(false)
      } else if (mid.centre > 6) {
        st.midDone = true
        track('mid', { how: 'other' })
      }
    }
    if (!st.midSaved && mid.centre < 3 && mid.ring >= 10) {
      st.midSaved = true
      cb.onLine('scoop_mid_saved')
      track('mid', { how: 'saved' })
      peak(true, true)
    }
    const g = melon.gone()
    if (!st.half && g >= 0.5 && g < 0.85) {
      st.half = true
      if (!st.midSaved) cb.onLine('scoop_half')
    }
    if (g >= 0.85 && !st.bowl) {
      st.bowl = 1
      st.scrapeA = 0
      sfx.scrape()
    }
  }

  function finishBowl() {
    const st = m0
    st.bowl = 2
    cb.onLine('scoop_bowl')
    act('melon')
    bump('scoop.melons')
    track('melon_done', { scoops: st.scoops, s: Math.round((performance.now() - st.t0) / 1000), flesh: melon.kind })
    peak(false)
    cb.onBowl(true)
  }

  function newMelon() {
    if (slide) return
    cb.onBowl(false)
    slide = { t: 0, phase: 'out' }
  }
  function loadNext() {
    melonN++
    const yellow = melonN % 2 === 1
    const go = (pal: Pal, kind: FleshKind) => {
      melon.reset(melonN, pal, kind)
      m0 = newMelonState()
      knockFreq = Math.random() < 0.5 ? 110 : 150
      slideX = -480
      slide = { t: 0, phase: 'in' }
    }
    if (yellow)
      import('./yellow').then(
        (m) => go(m.YELLOW, 'yellow'),
        () => go(RED, 'red'),
      )
    else go(RED, 'red')
  }

  // ---------- eating and spitting ----------
  function release() {
    sfx.carveStop()
    sfx.skid(0)
    sp.skid = false
    if (sp.vol <= 0) return
    sfx.lift()
    liftT = 0
    sp.lift = 1
  }

  function eatNow() {
    const n = sp.seeds.length
    if (ball) fly = { t: 0, x: sp.fx - 36 - 4 * Math.cos(Math.atan2(64, 36)), y: sp.fy - 64, img: ball, n }
    const bx = sp.biteX,
      by = sp.biteY
    sp.vol = 0
    sp.s = 0
    sp.seeds = []
    sp.full = false
    ball = null
    ballR = 0
    m0.scoops++
    scoops++
    bump('scoop.n')
    act('scoop')
    cb.onCount(scoops)
    afterScoop(bx, by)
    // spit the seeds 300 ms after the bites
    for (let i = 0; i < n; i++) {
      const miss = !m0.missed && m0.scoops >= 3
      if (miss) m0.missed = true
      const sp2 = rimSpot(Math.random)
      flying.push({ t: 0, delay: FLY_S + 0.3 + i * 0.14, x0: 195 + (Math.random() - 0.5) * 80, x1: miss ? (Math.random() < 0.5 ? -60 : 450) : sp2.x, y1: miss ? CY + 300 : sp2.y, ang: sp2.ang, miss })
    }
  }

  function landSeed(f: Flying) {
    if (f.miss) {
      sfx.tick(0)
      const ex = f.x1 < 0 ? 8 : 382
      offer('scoop', 'seed', () => [view.ox + ex * view.s, view.oy + (CY + 290) * view.s] as const, 400)
      return
    }
    plate.push({ x: f.x1, y: f.y1, ang: f.ang })
    haptic(5)
    if (plate.length === 10 && !seedsTold) {
      seedsTold = true
      cb.onLine('scoop_seeds')
      track('seeds', { n: 10 })
    }
  }

  // ---------- input ----------
  const toWorld = (e: PointerEvent) => ({ x: (e.clientX - view.ox) / view.s, y: (e.clientY - view.oy) / view.s })
  let primary = -1
  /** the spoon goes into the flesh if its bowl is over some. Asked on the press, and again on every step while the
   *  finger stays down: a press that lands while the last scoop is on its way to the mouth, or one that starts on
   *  the rind or the mat and is dragged onto the flesh, still digs. */
  function tryBite(): boolean {
    const b = bowl()
    if (!overFlesh(b.x, b.y)) return false
    melon.begin()
    sp.dig = true
    sp.resist = true
    sp.biteT = 0
    sp.biteX = b.x
    sp.biteY = b.y
    sp.s = 0
    sp.tickS = 0
    sp.vol = 0
    sp.full = false
    sp.seeds = []
    sp.vx = sp.vy = 0
    sfx.bite()
    haptic(10)
    if (melon.wetAt(b.x, b.y) > 0) {
      ripple = { x: b.x, y: b.y, t: 0 }
      sfx.juice()
    }
    return true
  }
  const onDown = (e: PointerEvent) => {
    if (shot) return
    if (primary !== -1 && e.pointerId !== primary) return
    primary = e.pointerId
    sfx.unlock()
    if (!first) {
      first = true
      m0.t0 = performance.now()
      cb.onFirst()
    }
    const p = toWorld(e)
    sp.on = true
    sp.tx = p.x
    sp.ty = p.y
    sp.fx = p.x
    sp.fy = p.y
    sp.vx = sp.vy = 0
    sp.down = true
    try {
      canvas.setPointerCapture?.(e.pointerId)
    } catch {
      /* a synthetic or already-lifted pointer */
    }
    if (m0.bowl === 2) return newMelon()
    // the last scoop still leaving the spoon: the press is kept, and step() bites as soon as the spoon is free
    if (m0.bowl || slide || liftT >= 0 || fly) return
    if (tryBite()) return
    // a knock on the rind (the finger on the green edge or the white rind)
    const r = Math.hypot(p.x - CX - slideX, p.y - CY)
    if (r > R_FLESH - 1 && r < 168) {
      knocks++
      shiver = 0.15
      sfx.knock(knockFreq)
      haptic(12)
      act('thump')
      if (knocks === 1) cb.onLine('scoop_knock1')
      else if (knocks === 2) cb.onLine('scoop_knock2')
      const fx = e.clientX,
        fy = e.clientY
      offer('scoop', 'rind', () => [fx, fy] as const, 600)
    }
  }
  const onMove = (e: PointerEvent) => {
    if (shot) return
    if (primary !== -1 && e.pointerId !== primary) return
    const p = toWorld(e)
    if (e.pointerType === 'mouse') {
      sp.on = true
      canvas.style.cursor = 'none'
    }
    sp.tx = p.x
    sp.ty = p.y
  }
  const onUp = (e: PointerEvent) => {
    if (shot) return
    if (e.pointerId !== primary) return
    primary = -1
    sp.down = false
    if (sp.dig) {
      sp.dig = false
      release()
    }
  }
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !sp.down) {
      sp.on = false
      canvas.style.cursor = ''
    }
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('pointerleave', onLeave)

  // ---------- the step ----------
  let juiceClock = 0
  function step(dt: number) {
    const now = performance.now()
    const ox = sp.fx,
      oy = sp.fy
    if (sp.dig && sp.down) {
      if (sp.resist) {
        // in the flesh: a spring toward the finger, capped at 520 px/s (trails a fast finger, then catches up)
        sp.vx += ((sp.tx - sp.fx) * 260 - sp.vx * 26) * dt
        sp.vy += ((sp.ty - sp.fy) * 260 - sp.vy * 26) * dt
        const v = Math.hypot(sp.vx, sp.vy)
        if (v > SPEED_CAP) {
          sp.vx *= SPEED_CAP / v
          sp.vy *= SPEED_CAP / v
        }
        sp.fx += sp.vx * dt
        sp.fy += sp.vy * dt
      } else {
        // over a hole (or skidding on the rind, or full): 1:1
        sp.fx = sp.tx
        sp.fy = sp.ty
        sp.vx = sp.vy = 0
      }
      sp.biteT += dt
      const moved = Math.hypot(sp.fx - ox, sp.fy - oy)
      const b = bowl()
      let cutVol = 0
      let skid = false
      if (!sp.full) {
        if (sp.biteT > 0.12) sp.s += moved
        const d = sp.biteT < 0.12 ? (8 * sp.biteT) / 0.12 : Math.min(24, 8 + 0.2 * sp.s)
        const r = melon.cut(b.x, b.y, d)
        cutVol = r.vol
        skid = r.rind
        sp.vol += r.vol
        sp.seeds.push(...r.seeds)
        if (r.vol > 0) {
          sp.tickS += moved
          if (sp.tickS >= 14) {
            sp.tickS -= 14
            haptic(4)
          }
          updateBall()
        }
        if (sp.s >= FULL_S) {
          sp.full = true
          haptic(16)
          updateBall(true)
        }
      }
      sp.resist = !sp.full && !skid && (cutVol > 0 || sp.biteT < 0.15)
      sp.speed = moved / Math.max(dt, 1e-3)
      if (cutVol > 0 && !skid) sfx.carve(sp.speed, dt)
      else sfx.carve(0, dt)
      if (skid) {
        if (!sp.skid) {
          skids++
          if (!m0.rind) {
            m0.rind = true
            cb.onLine('scoop_rind')
            track('rind')
          }
        }
        m0.streaks.push([ox - 36 - CX - slideX, oy - 64 - CY, b.x, b.y])
        if (m0.streaks.length > 300) m0.streaks.shift()
      }
      sp.skid = skid
      sfx.skid(skid ? Math.min(1, sp.speed / 200 + 0.3) : 0)
    } else {
      // hovering (mouse) or resting: the spoon follows the pointer
      sp.fx += (sp.tx - sp.fx) * Math.min(1, dt * 40)
      sp.fy += (sp.ty - sp.fy) * Math.min(1, dt * 40)
      // a finger still down with an empty, free spoon: bite the moment the bowl is over flesh
      if (sp.down && !sp.dig && !m0.bowl && !slide && liftT < 0 && !fly) tryBite()
    }

    // the lift and the ball's trip to the mouth
    if (liftT >= 0) {
      liftT += dt
      if (liftT >= LIFT_S) {
        liftT = -1
        eatNow()
      }
    }
    if (fly) {
      fly.t += dt
      if (fly.t >= FLY_S) {
        fly = null
        sfx.eat()
        sp.lift = 0
      }
    } else if (liftT < 0 && sp.lift > 0) sp.lift = Math.max(0, sp.lift - dt * 4)
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]
      const was = f.t
      f.t += dt
      if (was < f.delay && f.t >= f.delay) sfx.seed(0.4)
      if (f.t >= f.delay + 0.4) {
        flying.splice(i, 1)
        landSeed(f)
      }
    }
    if (ripple && (ripple.t += dt) > 0.5) ripple = null
    if (shiver > 0) shiver = Math.max(0, shiver - dt)

    // the last scrape round the inside, then a bowl
    if (m0.bowl === 1) {
      const a0 = m0.scrapeA
      m0.scrapeA += (dt / 0.7) * Math.PI * 2
      melon.scrape(a0 - Math.PI, Math.min(m0.scrapeA, Math.PI * 2) - Math.PI)
      if (m0.scrapeA >= Math.PI * 2) finishBowl()
    }
    // the shell slides off to the right; a new half slides in from the left
    if (slide) {
      slide.t += dt
      const k = Math.min(1, slide.t / 0.45)
      const e = k * k * (3 - 2 * k)
      if (slide.phase === 'out') {
        slideX = e * 480
        if (k >= 1) {
          slide = null
          loadNext()
        }
      } else {
        slideX = -480 * (1 - e)
        if (k >= 1) {
          slide = null
          slideX = 0
          sfx.knock(90, 0.3)
          m0.t0 = performance.now()
        }
      }
    }

    // juice: each pit deeper than 12 px fills 0.6 px/s up to 4 px, from when it was first seen
    juiceClock += dt
    if (juiceClock > 0.3 && !sp.dig && !m0.bowl) {
      juiceClock = 0
      const pits = m0.pits
      melon.setJuice((deep) => {
        const key = (((deep % N) >> 3) << 8) | ((deep / N) >> 3)
        let t0 = pits.get(key)
        if (t0 === undefined) pits.set(key, (t0 = now))
        return (0.6 * (now - t0)) / 1000
      })
    }
  }

  // ---------- drawing ----------
  function draw() {
    const g = stage.ctx
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (backdrop) g.drawImage(backdrop, 0, 0)
    const t0 = performance.now()
    const ms = melon.render()
    if (ms) H.renderMs = ms
    const k = view.s * view.dpr
    g.setTransform(k, 0, 0, k, view.ox * view.dpr, view.oy * view.dpr)
    for (const s of plate) plateSeed(g, s.x, s.y, s.ang, '#1E1410')
    const jx = slideX + (shiver > 0 ? Math.sin(shiver * 140) * 1 : 0)
    g.save()
    g.translate(jx, 0)
    if (side) g.drawImage(side, SIDE_RECT[0], SIDE_RECT[1], SIDE_RECT[2], SIDE_RECT[3])
    g.imageSmoothingQuality = 'high'
    g.drawImage(melon.canvas, CX - 165, CY - 165, 330, 330)
    for (const p of melon.pools) poolGlint(g, CX + p.x, CY + p.y, p.rx, p.ry)
    // chalky streaks where the spoon skidded on the rind
    if (m0.streaks.length) {
      g.strokeStyle = 'rgba(255,255,250,0.22)'
      g.lineWidth = 2.6
      g.lineCap = 'round'
      g.beginPath()
      for (const [x0, y0, x1, y1] of m0.streaks) {
        g.moveTo(CX + x0, CY + y0)
        g.lineTo(CX + x1, CY + y1)
      }
      g.stroke()
    }
    if (ripple) {
      const a = 1 - ripple.t / 0.5
      g.strokeStyle = `rgba(255,235,235,${0.6 * a})`
      g.lineWidth = 1
      g.beginPath()
      g.ellipse(CX + ripple.x, CY + ripple.y, 4 + ripple.t * 30, 3 + ripple.t * 22, 0, 0, Math.PI * 2)
      g.stroke()
    }
    g.restore()
    if (sp.on) {
      const b = bowl()
      const over = Math.hypot(b.x, b.y) < R_FLESH + BOWL_A * 0.3 ? 1 : 0
      drawSpoon(g, sp.fx, sp.fy, { lift: sp.lift, sunk: sp.dig && sp.resist ? 1 : 0, red: over, ball, ballScale: melon.K / 2 })
    }
    // the ball leaves toward the viewer: it grows 1 to 1.6 (reduced motion: no zoom) and slides off the bottom
    if (fly) {
      const e = fly.t / FLY_S
      const sc = reduced ? 1 : 1 + 0.6 * e
      const bottom = (view.h - view.oy) / view.s + 60
      const y = fly.y + (bottom - fly.y) * e * e
      const w = (fly.img.width / (melon.K / 2)) * sc
      g.globalAlpha = reduced ? 1 - e : 1
      g.drawImage(fly.img, fly.x - w / 2, y - w / 2, w, w)
      g.globalAlpha = 1
    }
    // spat seeds: from the bottom of the screen in an arc to the rim
    for (const f of flying) {
      if (f.t < f.delay) continue
      const e = Math.min(1, (f.t - f.delay) / 0.4)
      const y0 = (view.h - view.oy) / view.s + 10
      const x = f.x0 + (f.x1 - f.x0) * e
      const y = y0 + (f.y1 - y0) * e - Math.sin(e * Math.PI) * 140
      plateSeed(g, x, y, f.ang + e * 6, '#1E1410')
    }
    H.frame.n++
    const dtm = performance.now() - t0
    H.frame.sum += dtm
    H.frame.max = Math.max(H.frame.max, dtm)
  }

  draw()
  H.stats = () => {
    const mid = melon.middle()
    return { vol: sp.vol, s: sp.s, scoops, gone: melon.gone(), K: melon.K, centre: mid.centre, ring: mid.ring, melons: melonN, kind: melon.kind, plate: plate.length }
  }
  requestAnimationFrame(() => (H.ready = true))
  if (!shot) {
    sp.fx = sp.tx = 286
    sp.fy = sp.ty = 572
    sp.on = true
  }
  const stopLoop = shot
    ? () => {}
    : runLoop((dt) => {
        step(dt)
        draw()
      })

  return {
    dispose() {
      stopLoop()
      disposeCanvas()
      sfx.carveStop()
      sfx.skid(0)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
    },
  }
}

/** phone: the 390 x 844 layout as drawn; larger screens scale with the smaller side, up to 2.2 */
function computeView(st: Stage, og: boolean): View {
  let s = Math.min(st.w / 390, st.h / 600, 2.2)
  if (og) s = st.h / 470
  const cx = og ? st.w * 0.68 : st.w / 2
  return { s, ox: cx - 195 * s, oy: og ? st.h / 2 - 405 * s : st.h / 2 - 422 * s, dpr: st.dpr, w: st.w, h: st.h }
}
