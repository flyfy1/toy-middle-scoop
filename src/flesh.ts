// The melon's cut face as a height field (spec 3): 165 x 165 cells of 2 px, each storing the depth dug `h`
// (0 down to limit(r)). Shading is per image pixel (K image px per cell): per-cell macro colour and normal,
// bilinearly interpolated, then a fixed per-pixel grain (granule domes, sparkle, radial veins), seeds and juice.
// Coordinates here are world px relative to the melon's centre (world = CSS px at 390 x 844).

export const N = 165
export const HALF = (N - 1) / 2
export const R_FLESH = 145
export const R_RIND = 159
export const R_FACE = 165
export const DEPTH_K = 0.3
/** the spoon's bowl: an ellipse 64 x 44, long axis along the handle */
export const BOWL_A = 32
export const BOWL_B = 22
export const PHI = Math.atan2(64, 36)
const COS_P = Math.cos(PHI)
const SIN_P = Math.sin(PHI)

export function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeNoise(seed: number) {
  const r = rng(seed)
  const T = new Float32Array(512).map(() => r())
  const P = new Uint16Array(512).map((_, i) => i & 255)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    const t = P[i]
    P[i] = P[j]
    P[j] = t
  }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i]
  const h = (x: number, y: number) => T[P[(P[x & 255] + y) & 511]]
  return (x: number, y: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y)
    const fx = x - xi,
      fy = y - yi
    const u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy)
    const a = h(xi, yi),
      b = h(xi + 1, yi),
      c = h(xi, yi + 1),
      d = h(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
}

export const limitAt = (r: number) => (r < R_FLESH ? DEPTH_K * Math.sqrt(R_FLESH * R_FLESH - r * r) : 0)

export interface Seed {
  x: number
  y: number
  /** depth of the seed's centre below the cut face */
  d: number
  ang: number
  alive: boolean
}
export const SEED_A = 6
export const SEED_B = 3.5
const SEED_T = 2

export interface Pool {
  x: number
  y: number
  rx: number
  ry: number
}

export type FleshKind = 'red' | 'yellow'
export interface Pal {
  body: [number, number, number]
  pale: [number, number, number]
  pink: [number, number, number]
  seed: [number, number, number]
  juice: [number, number, number]
}
export const RED: Pal = { body: [224, 38, 58], pale: [247, 167, 160], pink: [253, 226, 214], seed: [26, 16, 13], juice: [184, 20, 42] }

// light from the top left; the viewer straight above (glints use the half vector)
const LX = -0.52,
  LY = -0.64,
  LZ = 0.56
const LXY = Math.hypot(LX, LY)
const TAN_E = LZ / LXY
const DXL = LX / LXY,
  DYL = LY / LXY
const HL = Math.hypot(LX, LY, LZ + 1)
const HX = LX / HL,
  HY = LY / HL,
  HZ = (LZ + 1) / HL

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

export class Melon {
  readonly K: number
  readonly W: number
  readonly canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private img: ImageData
  pal: Pal
  kind: FleshKind
  h = new Float32Array(N * N)
  lim = new Float32Array(N * N)
  hStart = new Float32Array(N * N)
  rough = new Float32Array(N * N)
  wet = new Float32Array(N * N)
  private torn = new Float32Array(N * N)
  private mott = new Float32Array(N * N)
  private rad = new Float32Array(N * N)
  private edge = new Float32Array(N * N)
  private edgeA = new Float32Array(720)
  private seedBase = 1
  /** 0 where the flesh left over the rind is gone (under 1 px), 1 from 6 px up */
  private thin = new Float32Array(N * N)
  // per-cell lit colour and normal
  private cR = new Float32Array(N * N)
  private cG = new Float32Array(N * N)
  private cB = new Float32Array(N * N)
  private nX = new Float32Array(N * N)
  private nY = new Float32Array(N * N)
  private nZ = new Float32Array(N * N)
  // per image pixel
  private gX: Int8Array
  private gY: Int8Array
  private gE: Uint8Array
  private gS: Uint8Array
  private vein: Uint8Array
  private seedMap: Uint8Array
  seeds: Seed[] = []
  pools: Pool[] = []
  totalVol = 0
  private dirty = { x0: N, y0: N, x1: -1, y1: -1 }

  constructor(K: number, seed: number) {
    this.K = K
    this.W = N * K
    this.kind = 'red'
    this.pal = RED
    this.canvas = document.createElement('canvas')
    this.canvas.width = this.canvas.height = this.W
    this.ctx = this.canvas.getContext('2d')!
    this.img = this.ctx.createImageData(this.W, this.W)
    const nz = makeNoise(seed * 7 + 3)
    const nz2 = makeNoise(seed * 13 + 5)
    const edgeOf = (a: number) => 143.2 + (nz(Math.cos(a) * 3 + 20, Math.sin(a) * 3 + 20) - 0.5) * 3.2 + (nz2(Math.cos(a) * 9 + 7, Math.sin(a) * 9 + 7) - 0.5) * 1.2
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const c = j * N + i
        const x = (i - HALF) * 2,
          y = (j - HALF) * 2
        const r = Math.hypot(x, y)
        this.rad[c] = r
        this.lim[c] = limitAt(r)
        this.totalVol += this.lim[c] * 4
        this.torn[c] = (nz(i / 3.2, j / 3.2) - 0.5) * 2.6 + (nz2(i / 1.4, j / 1.4) - 0.5) * 1.4
        this.mott[c] = nz2(i / 14, j / 14) - 0.5 + (nz(i / 5, j / 5) - 0.5) * 0.4
        // where the red ends: a slightly irregular line just inside the rind
        const a = Math.atan2(y, x)
        this.edge[c] = edgeOf(a)
      }
    for (let k = 0; k < 720; k++) this.edgeA[k] = edgeOf((k / 720) * Math.PI * 2 - Math.PI)
    const P = this.W * this.W
    this.gX = new Int8Array(P)
    this.gY = new Int8Array(P)
    this.gE = new Uint8Array(P)
    this.gS = new Uint8Array(P)
    this.vein = new Uint8Array(P)
    this.seedMap = new Uint8Array(P)
    this.makeGrain(seed)
    this.seedBase = seed
    this.makeSeeds(seed)
    this.markAll()
  }

  /** a new half: fresh flesh, new seeds (the grain stays) */
  reset(n: number, pal: Pal, kind: FleshKind) {
    this.h.fill(0)
    this.rough.fill(0)
    this.wet.fill(0)
    this.pools = []
    this.pal = pal
    this.kind = kind
    this.seedMap.fill(0)
    this.makeSeeds(this.seedBase + n * 1009)
    this.markAll()
  }

  /** granules: a jittered-grid Voronoi, each cell a little dome; size about 2.6 world px */
  private makeGrain(seed: number) {
    const K = this.K,
      W = this.W
    const G = 1.3 * K
    const GN = Math.ceil(W / G) + 2
    const r = rng(seed * 31 + 11)
    const fx = new Float32Array(GN * GN),
      fy = new Float32Array(GN * GN),
      fs = new Float32Array(GN * GN)
    for (let j = 0; j < GN; j++)
      for (let i = 0; i < GN; i++) {
        const k = j * GN + i
        fx[k] = (i + 0.1 + 0.8 * r()) * G
        fy[k] = (j + 0.1 + 0.8 * r()) * G
        fs[k] = r()
      }
    const vn = makeNoise(seed * 3 + 1)
    const c0 = (W - 1) / 2
    for (let py = 0; py < W; py++)
      for (let px = 0; px < W; px++) {
        const x = px + 0.5,
          y = py + 0.5
        const gi = Math.floor(x / G),
          gj = Math.floor(y / G)
        let d1 = 1e9,
          d2 = 1e9,
          k1 = 0
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const ii = gi + di,
              jj = gj + dj
            if (ii < 0 || jj < 0 || ii >= GN || jj >= GN) continue
            const k = jj * GN + ii
            const dx = x - fx[k],
              dy = y - fy[k]
            const d = dx * dx + dy * dy
            if (d < d1) {
              d2 = d1
              d1 = d
              k1 = k
            } else if (d < d2) d2 = d
          }
        const p = py * W + px
        const dx = (x - fx[k1]) / G,
          dy = (y - fy[k1]) / G
        const e = (Math.sqrt(d2) - Math.sqrt(d1)) / G
        const soft = clamp01(e / 0.45)
        const sm = soft * soft * (3 - 2 * soft)
        this.gX[p] = Math.max(-127, Math.min(127, Math.round(dx * 190 * sm)))
        this.gY[p] = Math.max(-127, Math.min(127, Math.round(dy * 190 * sm)))
        this.gE[p] = Math.round(clamp01(e / 0.32) * 255)
        this.gS[p] = Math.round(fs[k1] * 255)
        // radial veins: thin pale streaks from the centre, broken along their length
        const ax = (px - c0) / K,
          ay = (py - c0) / K
        const rr = Math.hypot(ax, ay)
        const th = Math.atan2(ay, ax)
        const s = Math.abs(Math.sin(th * 46 + vn(rr / 22, 3) * 5))
        const along = vn(th * 30, rr / 9)
        const v = Math.pow(1 - s, 5) * clamp01((along - 0.5) * 2.5) * clamp01((rr - 14) / 30) * 0.6
        this.vein[p] = Math.round(clamp01(v) * 255)
      }
  }

  /** 42 seeds in three lobes between 45% and 80% of the radius, at depths 4 px to 80% of the limit */
  private makeSeeds(seed: number) {
    const r = rng(seed * 17 + 9)
    const rot = r() * Math.PI * 2
    this.seeds = []
    let guard = 0
    while (this.seeds.length < 42 && guard++ < 4000) {
      const lobe = this.seeds.length % 3
      const ang = rot + (lobe * 2 * Math.PI) / 3 + (r() - 0.5) * 1.1
      const rr = R_FLESH * (0.45 + 0.35 * r())
      const x = Math.cos(ang) * rr,
        y = Math.sin(ang) * rr
      if (Math.hypot(x, y) < 38) continue
      const lim = limitAt(rr)
      const d = 4 + r() * (0.8 * lim - 4)
      if (this.seeds.some((s) => Math.hypot(s.x - x, s.y - y) < 11 && Math.abs(s.d - d) < 6)) continue
      if (this.seeds.some((s) => Math.hypot(s.x - x, s.y - y) < 7)) continue
      this.seeds.push({ x, y, d, ang: Math.atan2(y, x) + (r() - 0.5) * 0.5, alive: true })
    }
    const K = this.K,
      W = this.W,
      c0 = (W - 1) / 2
    this.seeds.forEach((s, idx) => {
      const R = (SEED_A + 2.5) * K
      const sx = c0 + s.x * (K / 2),
        sy = c0 + s.y * (K / 2)
      for (let py = Math.floor(sy - R); py <= sy + R; py++)
        for (let px = Math.floor(sx - R); px <= sx + R; px++) {
          if (px < 0 || py < 0 || px >= W || py >= W) continue
          const p = py * W + px
          if (this.seedMap[p]) continue
          const [u, w] = this.seedLocal(s, (px - c0) / (K / 2), (py - c0) / (K / 2))
          if (u * u + w * w < 2.2) this.seedMap[p] = idx + 1
        }
    })
  }

  /** a point in world coords in a seed's frame: u along its length (toward the rind), w across, both scaled to 1 */
  private seedLocal(s: Seed, x: number, y: number): [number, number] {
    const dx = x - s.x,
      dy = y - s.y
    const c = Math.cos(s.ang),
      sn = Math.sin(s.ang)
    const u = (dx * c + dy * sn) / SEED_A
    // teardrop: narrower toward the centre
    const b = SEED_B * (0.78 + 0.22 * Math.max(-1, Math.min(1, u)))
    const w = (-dx * sn + dy * c) / b
    return [u, w]
  }


  markAll() {
    this.dirty = { x0: 0, y0: 0, x1: N - 1, y1: N - 1 }
  }

  private mark(i0: number, j0: number, i1: number, j1: number) {
    const d = this.dirty
    d.x0 = Math.max(0, Math.min(d.x0, i0))
    d.y0 = Math.max(0, Math.min(d.y0, j0))
    d.x1 = Math.min(N - 1, Math.max(d.x1, i1))
    d.y1 = Math.min(N - 1, Math.max(d.y1, j1))
  }

  /** depth dug at a world point (nearest cell) */
  depthAt(x: number, y: number) {
    const i = Math.round(x / 2 + HALF),
      j = Math.round(y / 2 + HALF)
    if (i < 0 || j < 0 || i >= N || j >= N) return 0
    return this.h[j * N + i]
  }
  limitAt(x: number, y: number) {
    return limitAt(Math.hypot(x, y))
  }

  /** start of a spoonful: the cut is made against the surface as it was now */
  begin() {
    this.hStart.set(this.h)
  }

  /**
   * The bowl at (bx, by) cuts a paraboloid `d` px deep below the bite-in surface, never past the limit.
   * Returns the volume removed (px³), whether it hit the limit (the rind), and the seeds it took.
   */
  cut(bx: number, by: number, d: number): { vol: number; rind: boolean; seeds: Seed[] } {
    const h = this.h,
      hs = this.hStart,
      lim = this.lim,
      rough = this.rough
    const ext = BOWL_A + 2
    const i0 = Math.max(0, Math.floor((bx - ext) / 2 + HALF)),
      i1 = Math.min(N - 1, Math.ceil((bx + ext) / 2 + HALF))
    const j0 = Math.max(0, Math.floor((by - ext) / 2 + HALF)),
      j1 = Math.min(N - 1, Math.ceil((by + ext) / 2 + HALF))
    let vol = 0,
      rindHits = 0,
      under = 0,
      ci0 = N,
      cj0 = N,
      ci1 = -1,
      cj1 = -1
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * N + i
        if (lim[c] <= 0) continue
        const dx = (i - HALF) * 2 - bx,
          dy = (j - HALF) * 2 - by
        const u = (dx * COS_P + dy * SIN_P) / BOWL_A,
          w = (-dx * SIN_P + dy * COS_P) / BOWL_B
        // a torn, uneven edge: the bowl's outline wobbles with the flesh
        const q = (u * u + w * w) * (1 + 0.09 * this.torn[c])
        if (q >= 1) continue
        under++
        let t = hs[c] + d * (1 - q)
        if (t >= lim[c]) {
          t = lim[c]
          if (q < 0.5) rindHits++
        }
        if (t > h[c] + 0.01) {
          vol += (t - h[c]) * 4
          h[c] = t
          rough[c] = Math.min(1, rough[c] + 0.5)
          if (i < ci0) ci0 = i
          if (i > ci1) ci1 = i
          if (j < cj0) cj0 = j
          if (j > cj1) cj1 = j
        }
      }
    const taken: Seed[] = []
    if (vol > 0) {
      // the normals need a cell around; the cast shadow reaches down and to the right
      this.mark(ci0 - 2, cj0 - 2, ci1 + 11, cj1 + 13)
      for (const s of this.seeds) {
        if (!s.alive) continue
        const dx = s.x - bx,
          dy = s.y - by
        const u = (dx * COS_P + dy * SIN_P) / BOWL_A,
          w = (-dx * SIN_P + dy * COS_P) / BOWL_B
        const q = u * u + w * w
        if (q >= 0.8) continue
        const sc = Math.round(s.y / 2 + HALF) * N + Math.round(s.x / 2 + HALF)
        if (h[sc] >= s.d + 0.6 * SEED_T) {
          s.alive = false
          taken.push(s)
          this.markSeed(s)
        }
      }
    }
    return { vol, rind: under > 0 && rindHits > under * 0.12, seeds: taken }
  }

  private markSeed(s: Seed) {
    const i = Math.round(s.x / 2 + HALF),
      j = Math.round(s.y / 2 + HALF)
    this.mark(i - 6, j - 6, i + 6, j + 6)
  }

  /** a seed is seen once the surface over its centre has come down to its top */
  seedExposed(s: Seed) {
    // anywhere over its footprint: a seed in a pit wall shows, half in the flesh
    const ci = Math.round(s.x / 2 + HALF),
      cj = Math.round(s.y / 2 + HALF)
    let m = 0
    for (let j = cj - 2; j <= cj + 2; j++)
      for (let i = ci - 2; i <= ci + 2; i++) {
        if (i < 0 || j < 0 || i >= N || j >= N) continue
        m = Math.max(m, this.h[j * N + i])
      }
    return m >= s.d - SEED_T * 0.4
  }

  /** fraction of the flesh gone (flesh thinner than 6 px over the rind counts as gone) */
  gone() {
    let rem = 0
    const h = this.h,
      lim = this.lim
    for (let c = 0; c < N * N; c++) {
      const t = lim[c] - h[c]
      if (t >= 6) rem += t * 4
    }
    return 1 - rem / this.totalVol
  }

  /** remaining thickness at a world point */
  thickAt(x: number, y: number) {
    const i = Math.round(x / 2 + HALF),
      j = Math.round(y / 2 + HALF)
    if (i < 0 || j < 0 || i >= N || j >= N) return 0
    return this.lim[j * N + i] - this.h[j * N + i]
  }

  /**
   * Juice: each connected pit deeper than 12 px fills from its lowest cells to `levelOf(deepest cell)` px (at most 4).
   * `only` limits it to pits whose deepest cell is near one of the given points. Only cells whose juice changed are redrawn.
   */
  setJuice(levelOf: (deep: number) => number, only?: { x: number; y: number }[]) {
    const h = this.h,
      wet = this.wet
    const nw = new Float32Array(N * N)
    const pools: Pool[] = []
    const seen = new Uint8Array(N * N)
    const stack: number[] = []
    for (let c0 = 0; c0 < N * N; c0++) {
      if (seen[c0] || h[c0] <= 12) continue
      const cells: number[] = []
      let deep = c0
      stack.push(c0)
      seen[c0] = 1
      while (stack.length) {
        const c = stack.pop()!
        cells.push(c)
        if (h[c] > h[deep]) deep = c
        const i = c % N,
          j = (c / N) | 0
        if (i > 0 && !seen[c - 1] && h[c - 1] > 12) (seen[c - 1] = 1), stack.push(c - 1)
        if (i < N - 1 && !seen[c + 1] && h[c + 1] > 12) (seen[c + 1] = 1), stack.push(c + 1)
        if (j > 0 && !seen[c - N] && h[c - N] > 12) (seen[c - N] = 1), stack.push(c - N)
        if (j < N - 1 && !seen[c + N] && h[c + N] > 12) (seen[c + N] = 1), stack.push(c + N)
      }
      const dx = (deep % N) - HALF,
        dy = ((deep / N) | 0) - HALF
      if (only && !only.some((p) => Math.hypot(p.x - dx * 2, p.y - dy * 2) < 30)) continue
      // juice comes out of flesh: none in a pit scraped down to the rind; a wide flat pit only wets its lowest part
      if (this.lim[deep] - h[deep] < 3) continue
      const lv = Math.min(4, levelOf(deep))
      if (lv <= 0.05) continue
      let line = h[deep] - lv
      if (cells.length > 220) {
        const ds = cells.map((c) => h[c]).sort((a, b) => b - a)
        line = Math.max(line, ds[220])
      }
      let sx = 0,
        sy = 0,
        n = 0,
        mnx = 1e9,
        mxx = -1e9,
        mny = 1e9,
        mxy = -1e9
      for (const c of cells)
        if (h[c] > line) {
          nw[c] = h[c] - line
          const x = ((c % N) - HALF) * 2,
            y = (((c / N) | 0) - HALF) * 2
          sx += x
          sy += y
          n++
          mnx = Math.min(mnx, x)
          mxx = Math.max(mxx, x)
          mny = Math.min(mny, y)
          mxy = Math.max(mxy, y)
        }
      if (n) pools.push({ x: sx / n, y: sy / n, rx: (mxx - mnx) / 2 + 1, ry: (mxy - mny) / 2 + 1 })
    }
    for (let c = 0; c < N * N; c++)
      if (Math.abs(nw[c] - wet[c]) > 0.04) {
        const i = c % N,
          j = (c / N) | 0
        this.mark(i - 1, j - 1, i + 1, j + 1)
        wet[c] = nw[c]
      }
    this.pools = pools
  }

  /** is there juice at a world point? */
  wetAt(x: number, y: number) {
    const i = Math.round(x / 2 + HALF),
      j = Math.round(y / 2 + HALF)
    if (i < 0 || j < 0 || i >= N || j >= N) return 0
    return this.wet[j * N + i]
  }

  /** the scrape-clean sweep: everything between angles a0 and a1 comes down to a thin pale skin over the rind */
  scrape(a0: number, a1: number) {
    const h = this.h,
      lim = this.lim
    let ci0 = N,
      cj0 = N,
      ci1 = -1,
      cj1 = -1
    for (let c = 0; c < N * N; c++) {
      if (lim[c] <= 0) continue
      const i = c % N,
        j = (c / N) | 0
      let a = Math.atan2(j - HALF, i - HALF)
      if (a < a0) a += Math.PI * 2
      if (a < a0 || (a >= a1 && a1 - a0 < Math.PI * 2)) continue
      const keep = 1.2 + 1.3 * (0.5 + 0.5 * Math.sin(i * 0.7 + j * 0.3))
      const t = lim[c] - h[c]
      if (t > keep || this.wet[c] > 0) {
        h[c] = Math.max(h[c], lim[c] - keep)
        this.rough[c] = 1
        this.wet[c] = 0
        if (i < ci0) ci0 = i
        if (i > ci1) ci1 = i
        if (j < cj0) cj0 = j
        if (j > cj1) cj1 = j
      }
    }
    for (const sd of this.seeds) {
      let a = Math.atan2(sd.y, sd.x)
      if (a < a0) a += Math.PI * 2
      if (sd.alive && a >= a0 && (a < a1 || a1 - a0 >= Math.PI * 2)) {
        sd.alive = false
        this.markSeed(sd)
      }
    }
    if (ci1 >= 0) this.mark(ci0 - 2, cj0 - 2, ci1 + 11, cj1 + 13)
    this.pools = []
  }

  /** the middle: mean depth dug within 20 px of the centre, and the shallowest dig 38–80 px out */
  middle() {
    let sum = 0,
      n = 0,
      ringMin = 1e9
    for (let c = 0; c < N * N; c++) {
      const r = this.rad[c]
      if (r < 20) (sum += this.h[c]), n++
      else if (r > 38 && r < 80) ringMin = Math.min(ringMin, this.h[c])
    }
    return { centre: sum / n, ring: ringMin }
  }

  /**
   * The ball on the spoon: a rough dome of the same shaded flesh (same grain, same light), a wet highlight,
   * and `nSeeds` seeds. `fill` 0..1 is how much of the dome has formed (a half-formed ball is a low, ragged lump).
   * Returned at the face's resolution (K/2 image px per world px), centred.
   */
  ball(R: number, nSeeds: number, fill = 1, seed = 1): HTMLCanvasElement {
    const sc = this.K / 2
    const S = Math.ceil((R * 2 + 6) * sc)
    const cv = document.createElement('canvas')
    cv.width = cv.height = S
    const g = cv.getContext('2d')!
    const im = g.createImageData(S, S)
    const data = im.data
    const pal = this.pal
    const nz = makeNoise(seed * 5 + 77)
    const r = rng(seed * 9 + 1)
    const sd = Array.from({ length: nSeeds }, () => {
      const a = r() * Math.PI * 2,
        rr = 0.2 + 0.5 * r()
      return { x: Math.cos(a) * rr, y: Math.sin(a) * rr, ang: r() * Math.PI }
    })
    const W = this.W
    const ox = Math.floor(r() * (W - S - 2)),
      oy = Math.floor(r() * (W - S - 2))
    const c = (S - 1) / 2
    const height = 0.55 + 0.45 * fill
    for (let py = 0; py < S; py++)
      for (let px = 0; px < S; px++) {
        const x = (px - c) / sc / R,
          y = (py - c) / sc / R
        const ang = Math.atan2(y, x)
        const edgeR = 1 + (nz(Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2 + 5) - 0.5) * 0.18
        const rho = Math.hypot(x, y) / edgeR
        const o = (py * S + px) * 4
        if (rho >= 1) {
          data[o + 3] = 0
          continue
        }
        const alpha = clamp01((1 - rho) * R * sc * edgeR)
        // the dome, with lumps from the tearing
        const lump = (nz(x * 3.2 + 1, y * 3.2 + 1) - 0.5) * 0.7
        const zz = Math.sqrt(1 - rho * rho)
        let nx = x / edgeR + lump * 0.5,
          ny = y / edgeR + (nz(x * 3.2 + 9, y * 3.2 + 4) - 0.5) * 0.35,
          nzz = zz * height * 1.3 + 0.05
        // beads of mixed size: the grain is sampled at a scale that wanders over the ball
        const bs = 0.55 + 0.6 * nz(x * 1.7 + 30, y * 1.7 + 30)
        const p = Math.floor(oy + c + (py - c) * bs) * W + Math.floor(ox + c + (px - c) * bs)
        const gx = this.gX[p] / 150,
          gy = this.gY[p] / 150
        let mx = nx + gx * 0.85 * (1 - zz * 0.3),
          my = ny + gy * 0.85,
          mz = nzz
        const l0 = 1 / Math.hypot(nx, ny, nzz)
        nx *= l0
        ny *= l0
        nzz *= l0
        const l1 = 1 / Math.hypot(mx, my, mz)
        mx *= l1
        my *= l1
        mz *= l1
        const ndl = nx * LX + ny * LY + nzz * LZ
        const wrap = Math.max(0, (ndl + 0.35) / 1.35)
        const lum = 0.42 + 0.8 * wrap
        let R0 = pal.body[0] * Math.pow(lum, 0.75),
          G0 = pal.body[1] * Math.pow(lum, 1.5),
          B0 = pal.body[2] * Math.pow(lum, 1.35)
        const ndl1 = mx * LX + my * LY + mz * LZ
        const edge = this.gE[p] / 255
        const adj = (1 + 0.55 * (ndl1 - ndl)) * (1 - 0.36 * (1 - edge))
        R0 *= adj
        G0 *= adj
        B0 *= adj
        const nh = mx * HX + my * HY + mz * HZ
        const sp = this.gS[p] / 255
        if (sp > 0.4 && nh > 0.8) {
          const gl = Math.pow(nh, 40) * (sp - 0.4) * 3 * edge
          R0 += gl * 255
          G0 += gl * 236
          B0 += gl * 232
        }
        // the wet highlight on the dome
        const wh = Math.pow(Math.max(0, nx * HX + ny * HY + nzz * HZ), 70) * 0.75
        R0 += wh * 255
        G0 += wh * 245
        B0 += wh * 245
        // seeds caught in the ball
        for (const s of sd) {
          const dx = x - s.x,
            dy = y - s.y
          const cs = Math.cos(s.ang),
            sn = Math.sin(s.ang)
          const su = ((dx * cs + dy * sn) * R) / SEED_A,
            sw = ((-dx * sn + dy * cs) * R) / SEED_B
          const q = su * su + sw * sw
          if (q < 1) {
            const k = clamp01((1 - q) * 5)
            const sh = q < 0.25 && su < 0 && sw < 0 ? 120 : 0
            R0 = R0 * (1 - k) + (pal.seed[0] + sh) * k
            G0 = G0 * (1 - k) + (pal.seed[1] + sh) * k
            B0 = B0 * (1 - k) + (pal.seed[2] + sh) * k
          } else if (q < 1.8) {
            const k = (1.8 - q) * 0.3
            G0 *= 1 - k
            B0 *= 1 - k
            R0 *= 1 - k * 0.5
          }
        }
        data[o] = R0 > 255 ? 255 : R0
        data[o + 1] = G0 > 255 ? 255 : G0
        data[o + 2] = B0 > 255 ? 255 : B0
        data[o + 3] = alpha * 255
      }
    g.putImageData(im, 0, 0)
    return cv
  }

  /** recompute the dirty rectangle into the image; returns ms spent */
  render(): number {
    const d = this.dirty
    if (d.x1 < d.x0 || d.y1 < d.y0) return 0
    const t0 = performance.now()
    const x0 = d.x0,
      y0 = d.y0,
      x1 = d.x1,
      y1 = d.y1
    this.dirty = { x0: N, y0: N, x1: -1, y1: -1 }
    this.cells(Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(N - 1, x1 + 1), Math.min(N - 1, y1 + 1))
    const K = this.K
    const px0 = Math.max(0, Math.floor((x0 + 0.5) * K) - K),
      py0 = Math.max(0, Math.floor((y0 + 0.5) * K) - K)
    const px1 = Math.min(this.W - 1, Math.ceil((x1 + 0.5) * K) + K),
      py1 = Math.min(this.W - 1, Math.ceil((y1 + 0.5) * K) + K)
    this.pixels(px0, py0, px1, py1)
    this.ctx.putImageData(this.img, 0, 0, px0, py0, px1 - px0 + 1, py1 - py0 + 1)
    return performance.now() - t0
  }

  /** per-cell macro normal, shadow and lit colour */
  private cells(i0: number, j0: number, i1: number, j1: number) {
    const h = this.h,
      lim = this.lim,
      rough = this.rough,
      torn = this.torn,
      rad = this.rad,
      mott = this.mott
    const pal = this.pal
    const Hs = (c: number) => -h[c] + torn[c] * rough[c] * Math.min(1, (lim[c] - h[c]) / 4)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * N + i
        const r = rad[c]
        // macro normal from the slope of the surface (world px per world px)
        const cl = i > 0 ? c - 1 : c,
          cr = i < N - 1 ? c + 1 : c,
          cu = j > 0 ? c - N : c,
          cd = j < N - 1 ? c + N : c
        let gx = (Hs(cr) - Hs(cl)) / ((cr - cl) * 2 || 1)
        let gy = (Hs(cd) - Hs(cu)) / (((cd - cu) / N) * 2 || 1)
        if (r >= R_FLESH) gx = gy = 0
        let nx = -gx,
          ny = -gy,
          nz = 1
        const nl = 1 / Math.sqrt(nx * nx + ny * ny + 1)
        nx *= nl
        ny *= nl
        nz *= nl
        this.nX[c] = nx
        this.nY[c] = ny
        this.nZ[c] = nz
        // cast shadow: march toward the light over the height field
        let sh = 0
        const hc = h[c]
        if (hc > 0.5) {
          for (let k = 1; k <= 14; k++) {
            const dist = k * 2
            const si = Math.round(i + DXL * k),
              sj = Math.round(j + DYL * k)
            if (si < 0 || sj < 0 || si >= N || sj >= N) break
            const rise = hc - h[sj * N + si] - dist * TAN_E
            if (rise > 0) sh = Math.max(sh, clamp01(rise / 1.4))
          }
        }
        // colour
        let R: number, G: number, B: number
        if (r < R_FLESH) {
          // a crisp band at the rind: red, a few px of pale pink, then white (the edge line wobbles)
          const t = Math.min(lim[c] - h[c], (this.edge[c] - r) * 6 + 6 + h[c] * 0.4)
          const m = 1 + mott[c] * 0.12
          // body; paling over the last 12 px; under 6 px (counted as gone) pink-white; then the rind
          if (t >= 13) {
            R = pal.body[0] * m
            G = pal.body[1] * m
            B = pal.body[2] * m
          } else if (t >= 6) {
            const k = (t - 6) / 7
            const k2 = k * k * (3 - 2 * k)
            R = pal.pale[0] + (pal.body[0] * m - pal.pale[0]) * k2
            G = pal.pale[1] + (pal.body[1] * m - pal.pale[1]) * k2
            B = pal.pale[2] + (pal.body[2] * m - pal.pale[2]) * k2
          } else if (t >= 1) {
            const k = clamp01((t - 2.5) / 3.5)
            R = pal.pink[0] + (pal.pale[0] - pal.pink[0]) * k
            G = pal.pink[1] + (pal.pale[1] - pal.pink[1]) * k
            B = pal.pink[2] + (pal.pale[2] - pal.pink[2]) * k
          } else {
            const k = clamp01(t)
            R = 242 + (pal.pink[0] - 242) * k
            G = 245 + (pal.pink[1] - 245) * k
            B = 228 + (pal.pink[2] - 228) * k
          }
        } else if (r < R_RIND) {
          // white rind: faintly pink at the flesh, faintly green toward the skin
          const k = (r - R_FLESH) / (R_RIND - R_FLESH)
          if (k < 0.18) {
            const a = k / 0.18
            R = 246 + (242 - 246) * a
            G = 214 + (245 - 214) * a
            B = 200 + (228 - 200) * a
          } else if (k < 0.75) {
            R = 242 - (k - 0.18) * 20
            G = 245 - (k - 0.18) * 6
            B = 228 - (k - 0.18) * 36
          } else {
            const a = (k - 0.75) / 0.25
            R = 231 + (170 - 231) * a
            G = 242 + (204 - 242) * a
            B = 208 + (140 - 208) * a
          }
          R *= 1 + mott[c] * 0.04
          G *= 1 + mott[c] * 0.04
          B *= 1 + mott[c] * 0.04
        } else {
          // the skin edge: a thin light green, then the dark green
          const k = clamp01((r - R_RIND) / (R_FACE - R_RIND))
          const a = clamp01(k / 0.35)
          R = 120 + (31 - 120) * a
          G = 166 + (91 - 166) * a
          B = 92 + (46 - 92) * a
          if (k > 0.7) {
            R *= 0.78
            G *= 0.82
            B *= 0.8
          }
        }
        // light: wrapped diffuse, cast shadow, occlusion by depth; flesh keeps its red in the dark
        const ndl = nx * LX + ny * LY + nz * LZ
        const wrap = Math.max(0, (ndl + 0.35) / 1.35)
        const thc = r < R_FLESH ? clamp01((lim[c] - h[c] - 2) / 11) : 0
        const ao = 1 - Math.min(0.35, h[c] / 100) * (0.55 + 0.45 * thc)
        const lum = (0.4 + 0.15 * (1 - thc) + 0.78 * wrap * (1 - 0.8 * sh)) * ao
        if (r < R_FLESH) {
          // thick flesh keeps its red in the dark (light goes through it); the thin white inside does not
          R *= Math.pow(lum, 1 - 0.45 * thc)
          G *= Math.pow(lum, 1 + 0.5 * thc)
          B *= Math.pow(lum, 1 + 0.35 * thc)
        } else {
          R *= lum
          G *= lum
          B *= lum
        }
        // freshly broken flesh is wetter and deeper in colour
        if (r < R_FLESH) {
          const k = rough[c] * thc
          G *= 1 - 0.18 * k
          B *= 1 - 0.12 * k
        }
        this.thin[c] = thc
        this.cR[c] = R
        this.cG[c] = G
        this.cB[c] = B
      }
  }

  private pixels(px0: number, py0: number, px1: number, py1: number) {
    const K = this.K,
      W = this.W
    const data = this.img.data
    const cR = this.cR,
      cG = this.cG,
      cB = this.cB,
      nX = this.nX,
      nY = this.nY,
      nZ = this.nZ,
      rough = this.rough,
      wet = this.wet,
      h = this.h,
      thin = this.thin
    const gX = this.gX,
      gY = this.gY,
      gE = this.gE,
      gS = this.gS,
      vein = this.vein,
      seedMap = this.seedMap
    const pal = this.pal
    const c0 = (W - 1) / 2
    const half = K / 2
    const seedLive = this.seeds.map((s) => s.alive && this.seedExposed(s))
    for (let py = py0; py <= py1; py++) {
      let v = (py + 0.5) / K - 0.5
      if (v < 0) v = 0
      if (v > N - 1.001) v = N - 1.001
      const j = v | 0
      const fv = v - j
      for (let px = px0; px <= px1; px++) {
        let u = (px + 0.5) / K - 0.5
        if (u < 0) u = 0
        if (u > N - 1.001) u = N - 1.001
        const i = u | 0
        const fu = u - i
        const p = py * W + px
        const o = p * 4
        const wx = (px - c0) / half,
          wy = (py - c0) / half
        const rw = Math.sqrt(wx * wx + wy * wy)
        const alpha = clamp01((R_FACE - rw) * half + 0.5)
        if (alpha <= 0) {
          data[o + 3] = 0
          continue
        }
        const a = j * N + i,
          b = a + 1,
          c = a + N,
          dd = c + 1
        const w00 = (1 - fu) * (1 - fv),
          w10 = fu * (1 - fv),
          w01 = (1 - fu) * fv,
          w11 = fu * fv
        let R = cR[a] * w00 + cR[b] * w10 + cR[c] * w01 + cR[dd] * w11
        let G = cG[a] * w00 + cG[b] * w10 + cG[c] * w01 + cG[dd] * w11
        let B = cB[a] * w00 + cB[b] * w10 + cB[c] * w01 + cB[dd] * w11
        let nx = nX[a] * w00 + nX[b] * w10 + nX[c] * w01 + nX[dd] * w11
        let ny = nY[a] * w00 + nY[b] * w10 + nY[c] * w01 + nY[dd] * w11
        let nz = nZ[a] * w00 + nZ[b] * w10 + nZ[c] * w01 + nZ[dd] * w11
        const rg = rough[a] * w00 + rough[b] * w10 + rough[c] * w01 + rough[dd] * w11
        const wt = wet[a] * w00 + wet[b] * w10 + wet[c] * w01 + wet[dd] * w11
        const hp = h[a] * w00 + h[b] * w10 + h[c] * w01 + h[dd] * w11
        const flesh = rw < R_FLESH
        // granules: tilt the normal by the dome of the granule this pixel is in
        const th = thin[a] * w00 + thin[b] * w10 + thin[c] * w01 + thin[dd] * w11
        const amp = flesh ? (0.14 + 0.36 * rg) * (0.4 + 0.6 * th) : 0.03
        const gx = gX[p] / 150,
          gy = gY[p] / 150
        let mx = nx + gx * amp,
          my = ny + gy * amp,
          mz = nz
        const ml = 1 / Math.sqrt(mx * mx + my * my + mz * mz)
        mx *= ml
        my *= ml
        mz *= ml
        const ndl0 = nx * LX + ny * LY + nz * LZ
        const ndl1 = mx * LX + my * LY + mz * LZ
        const edge = gE[p] / 255
        let lumAdj = 1 + 0.55 * (ndl1 - ndl0)
        lumAdj *= 1 - (flesh ? 0.06 * rg * th : 0) * (1 - edge)
        if (flesh) lumAdj *= 0.95 + 0.1 * (gS[p] / 255) * th
        R *= lumAdj
        G *= lumAdj * (flesh ? 0.96 + 0.04 * edge : 1)
        B *= lumAdj * (flesh ? 0.96 + 0.04 * edge : 1)
        if (flesh) {
          // veins on the knife-cut face; sugary glints everywhere, more on the torn surface
          const vv = (vein[p] / 255) * (1 - rg) * clamp01(1 - hp)
          R += vv * 22
          G += vv * 30
          B += vv * 28
          const sp = gS[p] / 255
          const nh = mx * HX + my * HY + mz * HZ
          if (sp > 0.42 && nh > 0.8) {
            const g = Math.pow(nh, 40) * (sp - 0.42) * (1.6 + 1.4 * rg) * edge
            R += g * 255
            G += g * 236
            B += g * 232
          }
          // the knife-cut face: a broad soft sheen toward the light
          const sheen = Math.pow(Math.max(0, nx * HX + ny * HY + nz * HZ), 30) * (1 - rg) * 0.06
          const fall = clamp01(1 - Math.hypot(wx + 60, wy + 55) / 190)
          R += sheen * 255 + fall * fall * 22 * (1 - rg) * clamp01(1 - hp)
          G += sheen * 240 + fall * fall * 26 * (1 - rg) * clamp01(1 - hp)
          B += sheen * 240 + fall * fall * 26 * (1 - rg) * clamp01(1 - hp)
          // wet flesh in the deep: stronger gloss below 12 px
          if (hp > 12 && nh > 0.85) {
            const g = Math.pow(nh, 60) * clamp01((hp - 12) / 6) * 0.5
            R += g * 255
            G += g * 230
            B += g * 230
          }
        } else {
          const nh = mx * HX + my * HY + mz * HZ
          const g = Math.pow(Math.max(0, nh), 30) * 0.08
          R += g * 255
          G += g * 255
          B += g * 255
        }
        // the rind line on the cut face, per pixel so it stays crisp: red, a few px of pale pink, then white
        if (rw > 134 && rw < 147 && hp < 1.5) {
          const ai = (((Math.atan2(wy, wx) + Math.PI) / (Math.PI * 2)) * 720) | 0
          const tr = this.edgeA[ai >= 720 ? 719 : ai] - rw
          if (tr < 3.2) {
            const lit = lumAdj * 0.97
            let tR: number, tG: number, tB: number, k: number
            if (tr > 0.9) {
              k = clamp01((3.2 - tr) / 0.7)
              tR = pal.pale[0] * lit
              tG = pal.pale[1] * 1.08 * lit
              tB = pal.pale[2] * 1.08 * lit
            } else {
              k = 1
              const w = clamp01((0.9 - tr) / 0.9)
              tR = (pal.pale[0] + (246 - pal.pale[0]) * w) * lit
              tG = (pal.pale[1] * 1.08 + (240 - pal.pale[1] * 1.08) * w) * lit
              tB = (pal.pale[2] * 1.08 + (222 - pal.pale[2] * 1.08) * w) * lit
            }
            const kk = k * clamp01(1.5 - hp)
            R = R * (1 - kk) + tR * kk
            G = G * (1 - kk) + tG * kk
            B = B * (1 - kk) + tB * kk
          }
        }
        // juice: flat, darker, glossy
        if (wt > 0.02) {
          const k = clamp01(wt / 0.5)
          const jr = pal.juice[0] * 0.78,
            jg = pal.juice[1] * 0.7,
            jb = pal.juice[2] * 0.75
          R = R * (1 - k) + jr * k
          G = G * (1 - k) + jg * k
          B = B * (1 - k) + jb * k
          // flat and glossy: the window's soft reflection across it
          const refl = clamp01(0.5 - (wx + wy) / 400) * 0.07 * k
          R += refl * 255
          G += refl * 200
          B += refl * 205
        }
        // seeds: whole once exposed, sitting in the flesh; a dark shape through thin flesh before
        const si = seedMap[p]
        if (si) {
          const s = this.seeds[si - 1]
          if (s.alive) {
            const dx = wx - s.x,
              dy = wy - s.y
            const cs = Math.cos(s.ang),
              sn = Math.sin(s.ang)
            const su = (dx * cs + dy * sn) / SEED_A
            const bw = SEED_B * (0.78 + 0.22 * Math.max(-1, Math.min(1, su)))
            const sw = (-dx * sn + dy * cs) / bw
            const q = su * su + sw * sw
            const top = s.d - SEED_T * Math.sqrt(Math.max(0, 1 - q))
            if (q < 1 && seedLive[si - 1] && hp >= top - 0.6) {
              // the seed's own dome
              const k = Math.sqrt(1 - q)
              let snx = su * 0.8 * cs - sw * 0.8 * sn,
                sny = su * 0.8 * sn + sw * 0.8 * cs,
                snz = k + 0.25
              const sl = 1 / Math.hypot(snx, sny, snz)
              snx *= sl
              sny *= sl
              snz *= sl
              const dl = Math.max(0, snx * LX + sny * LY + snz * LZ)
              const sh = Math.pow(Math.max(0, snx * HX + sny * HY + snz * HZ), 50) * 0.9
              const edgeA = clamp01((1 - q) * 6)
              const sr = pal.seed[0] * (0.7 + 0.8 * dl) + sh * 255,
                sg = pal.seed[1] * (0.7 + 0.8 * dl) + sh * 240,
                sb = pal.seed[2] * (0.7 + 0.8 * dl) + sh * 230
              R = R * (1 - edgeA) + sr * edgeA
              G = G * (1 - edgeA) + sg * edgeA
              B = B * (1 - edgeA) + sb * edgeA
            } else if (q < 1) {
              // still under the flesh: a darker shadow through it
              const cover = top - hp
              const k = clamp01(1 - cover / 3.2) * 0.42 * Math.sqrt(Math.max(0, 1 - q))
              R *= 1 - k * 0.6
              G *= 1 - k
              B *= 1 - k * 0.9
            } else if (seedLive[si - 1] && q < 2) {
              // the socket around an exposed seed
              const k = (1 - (q - 1)) * 0.35
              R *= 1 - k * 0.5
              G *= 1 - k
              B *= 1 - k
            }
          }
        }
        data[o] = R > 255 ? 255 : R
        data[o + 1] = G > 255 ? 255 : G
        data[o + 2] = B > 255 ? 255 : B
        data[o + 3] = alpha * 255
      }
    }
  }
}
