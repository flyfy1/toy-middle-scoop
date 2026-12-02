// The still parts of the scene (spec 4) and the spoon. World = CSS px at 390 x 844; the caller sets the transform.
// The mat (凉席) with window light and a bar's shadow, the enamel plate with its chip, the melon's skin below the
// cut face (the slight tilt), the table fan's base in the top right corner.

import { BOWL_A, BOWL_B, PHI, R_FACE, makeNoise, rng } from './flesh'

export const CX = 195
export const CY = 400
export const PLATE_R = 185
export const PLATE_DY = 8

export interface View {
  s: number
  ox: number
  oy: number
  dpr: number
  w: number
  h: number
}

/** the background, baked once per size into a canvas at device resolution */
export function bakeBackdrop(v: View, seed: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.round(v.w * v.dpr)
  cv.height = Math.round(v.h * v.dpr)
  const g = cv.getContext('2d')!
  const k = v.s * v.dpr
  g.setTransform(k, 0, 0, k, v.ox * v.dpr, v.oy * v.dpr)
  // world rectangle covered by the screen
  const wx0 = -v.ox / v.s,
    wy0 = -v.oy / v.s,
    wx1 = (v.w - v.ox) / v.s,
    wy1 = (v.h - v.oy) / v.s
  mat(g, wx0, wy0, wx1, wy1, seed)
  windowLight(g, wx0, wy0, wx1, wy1)
  fan(g, wx1, wy0)
  plate(g, seed)
  return cv
}

/** the outside of the half and its shadow, baked apart so the melon can slide in and out */
export function bakeMelonSide(v: View): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  const k = v.s * v.dpr
  cv.width = Math.ceil(400 * k)
  cv.height = Math.ceil(420 * k)
  const g = cv.getContext('2d')!
  g.setTransform(k, 0, 0, k, (200 - CX) * k, (200 - CY) * k)
  melonSide(g)
  return cv
}
/** where bakeMelonSide's canvas goes, in world px */
export const SIDE_RECT = [CX - 200, CY - 200, 400, 420] as const

function mat(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number) {
  g.fillStyle = '#D3C294'
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  const r = rng(seed * 3 + 2)
  const nz = makeNoise(seed + 40)
  // long bamboo slats side by side, quiet: a soft lit edge and a faint seam, the odd node
  const SH = 11
  const j0 = Math.floor(y0 / SH) - 1,
    j1 = Math.ceil(y1 / SH) + 1
  for (let j = j0; j <= j1; j++) {
    const y = j * SH
    const v = 0.97 + r() * 0.05
    g.fillStyle = `rgba(${(220 * v) | 0},${(203 * v) | 0},${(158 * v) | 0},0.55)`
    g.fillRect(x0, y + 0.6, x1 - x0, SH - 1.2)
    g.fillStyle = 'rgba(255,250,228,0.16)'
    g.fillRect(x0, y + 1, x1 - x0, 1)
    g.fillStyle = 'rgba(120,96,50,0.13)'
    g.fillRect(x0, y + SH - 0.9, x1 - x0, 0.9)
    // the weave's binding thread every so often, and a node now and then
    for (let x = x0 - ((x0 % 64) + 64) + (j & 1) * 32; x < x1; x += 64) {
      g.fillStyle = 'rgba(120,96,50,0.08)'
      g.fillRect(x, y + 1, 1.2, SH - 2)
    }
    for (let k = 0; k < (x1 - x0) / 120; k++) {
      const x = x0 + r() * (x1 - x0)
      if (nz(x / 40, j) > 0.5) {
        g.fillStyle = 'rgba(140,112,60,0.12)'
        g.fillRect(x, y + 1, 1.6, SH - 2)
      }
    }
  }
}

function windowLight(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const lg = g.createLinearGradient(-40, -40, 420, 900)
  lg.addColorStop(0, 'rgba(255,246,214,0.32)')
  lg.addColorStop(0.45, 'rgba(255,246,214,0.06)')
  lg.addColorStop(1, 'rgba(60,40,10,0.16)')
  g.fillStyle = lg
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  // the window bar's shadow: a soft band falling along the light, across the top right
  g.save()
  g.translate(250, 90)
  g.rotate(Math.atan2(0.64, 0.52))
  const bg = g.createLinearGradient(0, -24, 0, 24)
  bg.addColorStop(0, 'rgba(70,50,15,0)')
  bg.addColorStop(0.3, 'rgba(70,50,15,0.13)')
  bg.addColorStop(0.7, 'rgba(70,50,15,0.13)')
  bg.addColorStop(1, 'rgba(70,50,15,0)')
  g.fillStyle = bg
  g.fillRect(-600, -24, 1400, 48)
  g.restore()
}

function fan(g: CanvasRenderingContext2D, wx1: number, wy0: number) {
  const x = wx1 + 8,
    y = wy0 + 34
  g.save()
  g.fillStyle = 'rgba(70,50,15,0.22)'
  g.beginPath()
  g.ellipse(x - 2, y + 12, 86, 80, 0, 0, Math.PI * 2)
  g.fill()
  const rg = g.createRadialGradient(x - 40, y - 10, 10, x - 10, y, 92)
  rg.addColorStop(0, '#F4F2EA')
  rg.addColorStop(0.7, '#DCD9CE')
  rg.addColorStop(1, '#B9B5A8')
  g.fillStyle = rg
  g.beginPath()
  g.ellipse(x - 8, y, 80, 74, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.7)'
  g.lineWidth = 1.2
  g.beginPath()
  g.ellipse(x - 8, y, 62, 57, 0, Math.PI * 0.45, Math.PI * 1.05)
  g.stroke()
  // the speed buttons
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i === 1 ? '#8FB3D9' : '#CFCBBE'
    g.beginPath()
    g.roundRect(x - 64 + i * 13, y + 40 - i * 7, 10, 8, 2)
    g.fill()
  }
  g.restore()
}

function plate(g: CanvasRenderingContext2D, seed: number) {
  const x = CX,
    y = CY + PLATE_DY
  // the shadow on the mat
  g.save()
  g.fillStyle = 'rgba(60,40,10,0.28)'
  g.filter = 'blur(6px)'
  g.beginPath()
  g.ellipse(x + 10, y + 14, PLATE_R + 2, PLATE_R + 2, 0, 0, Math.PI * 2)
  g.fill()
  g.restore()
  // enamel
  const rg = g.createRadialGradient(x - 60, y - 70, 20, x, y, PLATE_R)
  rg.addColorStop(0, '#FFFFFF')
  rg.addColorStop(0.8, '#F3F1EA')
  rg.addColorStop(1, '#E3E0D6')
  g.fillStyle = rg
  g.beginPath()
  g.arc(x, y, PLATE_R, 0, Math.PI * 2)
  g.fill()
  // the well's edge
  g.strokeStyle = 'rgba(150,140,120,0.25)'
  g.lineWidth = 2
  g.beginPath()
  g.arc(x, y, PLATE_R - 22, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = 'rgba(255,255,255,0.9)'
  g.lineWidth = 1.2
  g.beginPath()
  g.arc(x - 0.8, y - 1, PLATE_R - 21, Math.PI * 0.9, Math.PI * 1.7)
  g.stroke()
  // the thin blue rim
  g.strokeStyle = '#2F5DA6'
  g.lineWidth = 3.2
  g.beginPath()
  g.arc(x, y, PLATE_R - 1.8, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = 'rgba(255,255,255,0.55)'
  g.lineWidth = 0.8
  g.beginPath()
  g.arc(x, y, PLATE_R - 1.8, Math.PI * 1.05, Math.PI * 1.5)
  g.stroke()
  // one chip in the enamel: the dark iron under it, with a white broken edge
  const r = rng(seed * 11 + 4)
  const a = -0.55,
    cx = x + Math.cos(a) * (PLATE_R - 6),
    cy = y + Math.sin(a) * (PLATE_R - 6)
  g.beginPath()
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2
    const rr = 4.2 + r() * 2.8
    g.lineTo(cx + Math.cos(t) * rr * 1.3, cy + Math.sin(t) * rr)
  }
  g.closePath()
  g.fillStyle = '#FFFFFF'
  g.fill()
  g.beginPath()
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2
    const rr = 2.6 + r() * 1.8
    g.lineTo(cx + Math.cos(t) * rr * 1.3, cy + Math.sin(t) * rr)
  }
  g.closePath()
  g.fillStyle = '#2A2F3C'
  g.fill()
}

function melonSide(g: CanvasRenderingContext2D) {
  // its shadow on the plate
  g.save()
  g.fillStyle = 'rgba(80,60,40,0.35)'
  g.filter = 'blur(7px)'
  g.beginPath()
  g.ellipse(CX + 9, CY + 22, R_FACE + 1, R_FACE + 2, 0, 0, Math.PI * 2)
  g.fill()
  g.restore()
  // the outside of the half, seen below the cut face: dark green with darker stripes
  g.save()
  g.beginPath()
  g.ellipse(CX, CY + 11, R_FACE - 0.5, R_FACE + 1, 0, 0, Math.PI * 2)
  g.clip()
  g.fillStyle = '#1F5B2E'
  g.fillRect(CX - 170, CY - 170, 340, 360)
  g.strokeStyle = '#123A1C'
  g.lineCap = 'round'
  for (let i = -12; i <= 12; i++) {
    const x = CX + i * 14
    g.lineWidth = 5 + (i & 1) * 2
    g.beginPath()
    g.moveTo(x, CY + 60)
    for (let y = CY + 60; y <= CY + 180; y += 10) g.lineTo(x + Math.sin(y * 0.11 + i) * 2.2 + ((x - CX) * (y - CY - 60)) / 900, y)
    g.stroke()
  }
  // the round side darkens toward the bottom and catches a little light on the left
  const lg = g.createLinearGradient(0, CY + 140, 0, CY + 178)
  lg.addColorStop(0, 'rgba(0,0,0,0)')
  lg.addColorStop(1, 'rgba(0,0,0,0.35)')
  g.fillStyle = lg
  g.fillRect(CX - 170, CY + 100, 340, 90)
  const hg = g.createLinearGradient(CX - 165, 0, CX + 165, 0)
  hg.addColorStop(0, 'rgba(200,240,190,0.22)')
  hg.addColorStop(0.4, 'rgba(200,240,190,0)')
  g.fillStyle = hg
  g.fillRect(CX - 170, CY + 100, 340, 90)
  g.restore()
}

/** one seed on the plate (spat back) */
export function plateSeed(g: CanvasRenderingContext2D, x: number, y: number, ang: number, col: string) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.fillStyle = 'rgba(60,40,20,0.25)'
  g.beginPath()
  g.ellipse(1.2, 1.6, 4.8, 3, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = col
  g.beginPath()
  g.moveTo(-4.6, 0)
  g.bezierCurveTo(-4.6, -2.4, 3.2, -3.1, 4.6, 0)
  g.bezierCurveTo(3.2, 3.1, -4.6, 2.4, -4.6, 0)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.55)'
  g.beginPath()
  g.ellipse(-0.6, -1.1, 1.8, 0.6, -0.15, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

/** a hard white highlight on a pool of juice */
export function poolGlint(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  g.save()
  g.fillStyle = 'rgba(255,255,255,0.92)'
  g.beginPath()
  g.ellipse(x - rx * 0.35, y - ry * 0.35, Math.max(1.6, rx * 0.28), Math.max(0.9, ry * 0.12), -0.6, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

export interface SpoonOpts {
  /** 0 resting/hovering, 1 lifted (scale 1.08, the shadow spreads) */
  lift: number
  /** 0..1, how far the bowl is pushed into the flesh */
  sunk: number
  /** red reflected into the bowl from the flesh below */
  red: number
  ball?: HTMLCanvasElement | null
  /** the ball's canvas is at this many px per world px */
  ballScale?: number
}

/** the spoon held at the end of its handle: finger (fx, fy), the bowl at finger + (-36, -64) */
export function drawSpoon(g: CanvasRenderingContext2D, fx: number, fy: number, o: SpoonOpts) {
  const bx = fx - 36,
    by = fy - 64
  const sc = 1 + 0.08 * o.lift
  const shOff = 5 + 10 * o.lift - 4 * o.sunk
  const shBlur = 2.5 + 5 * o.lift
  // the shadow
  g.save()
  g.translate(bx + shOff * 0.8, by + shOff * 1.1)
  g.scale(sc, sc)
  g.filter = `blur(${shBlur}px)`
  g.fillStyle = `rgba(40,25,10,${0.3 - 0.08 * o.lift})`
  spoonPath(g, 36, 64)
  g.fill()
  g.restore()

  g.save()
  g.translate(bx, by)
  g.scale(sc, sc)
  // the handle: brushed steel, lit along one side
  const hx = 36,
    hy = 64
  const ux = Math.cos(PHI),
    uy = Math.sin(PHI)
  const nx = -uy,
    ny = ux
  const hg = g.createLinearGradient(nx * 6, ny * 6, -nx * 6, -ny * 6)
  hg.addColorStop(0, '#6E757D')
  hg.addColorStop(0.35, '#C9CED4')
  hg.addColorStop(0.55, '#F4F6F8')
  hg.addColorStop(0.75, '#A9B0B8')
  hg.addColorStop(1, '#5E656D')
  g.fillStyle = hg
  handlePath(g, hx, hy)
  g.fill()
  g.strokeStyle = 'rgba(40,44,50,0.45)'
  g.lineWidth = 0.7
  g.stroke()
  // the bowl: outside rim, then the concave inside (dark toward the light, bright on the far side)
  g.save()
  g.rotate(PHI)
  g.beginPath()
  g.ellipse(0, 0, BOWL_A, BOWL_B, 0, 0, Math.PI * 2)
  const rim = g.createLinearGradient(-BOWL_A, -BOWL_B, BOWL_A, BOWL_B)
  rim.addColorStop(0, '#F2F4F6')
  rim.addColorStop(0.5, '#9AA1A9')
  rim.addColorStop(1, '#D9DDE1')
  g.fillStyle = rim
  g.fill()
  g.beginPath()
  g.ellipse(0, 0, BOWL_A - 2.2, BOWL_B - 2.2, 0, 0, Math.PI * 2)
  g.restore()
  const lx = -0.55,
    ly = -0.65
  const ig = g.createRadialGradient(-lx * 14, -ly * 12, 2, 0, 0, BOWL_A)
  ig.addColorStop(0, '#FBFCFD')
  ig.addColorStop(0.35, '#C3C9CF')
  ig.addColorStop(0.75, '#7D858E')
  ig.addColorStop(1, '#5A616A')
  g.fillStyle = ig
  g.fill()
  if (o.red > 0) {
    const rr = g.createRadialGradient(4, 10, 2, 0, 4, BOWL_A)
    rr.addColorStop(0, `rgba(214,40,58,${0.32 * o.red})`)
    rr.addColorStop(1, `rgba(214,40,58,${0.08 * o.red})`)
    g.fillStyle = rr
    g.fill()
  }
  // a sharp highlight on the inside far wall
  g.save()
  g.clip()
  g.strokeStyle = 'rgba(255,255,255,0.85)'
  g.lineWidth = 2
  g.beginPath()
  g.ellipse(-2, -2, BOWL_A - 6, BOWL_B - 6, PHI, Math.PI * 0.05 + PHI * 0, Math.PI * 0.55)
  g.stroke()
  g.restore()
  // the ball
  if (o.ball) {
    const k = 1 / (o.ballScale || 1)
    const w = o.ball.width * k
    const cx = -Math.cos(PHI) * 4,
      cy = -Math.sin(PHI) * 4
    g.save()
    g.fillStyle = 'rgba(60,10,15,0.35)'
    g.filter = 'blur(2px)'
    g.beginPath()
    g.arc(cx + 2.5, cy + 3, w / 2 - 3, 0, Math.PI * 2)
    g.fill()
    g.restore()
    g.drawImage(o.ball, cx - w / 2, cy - w / 2, w, w)
  }
  g.restore()
}

function handlePath(g: CanvasRenderingContext2D, hx: number, hy: number) {
  const ux = Math.cos(PHI),
    uy = Math.sin(PHI)
  const nx = -uy,
    ny = ux
  const L = Math.hypot(hx, hy) + 14
  const a = BOWL_A - 4
  const w0 = 3.2,
    w1 = 6.4
  g.beginPath()
  g.moveTo(ux * a + nx * w0, uy * a + ny * w0)
  g.quadraticCurveTo(ux * (a + 16) + nx * w0 * 0.8, uy * (a + 16) + ny * w0 * 0.8, ux * (L - 6) + nx * w1, uy * (L - 6) + ny * w1)
  g.arc(ux * (L - 6), uy * (L - 6), w1, PHI + Math.PI / 2, PHI - Math.PI / 2, true)
  g.quadraticCurveTo(ux * (a + 16) - nx * w0 * 0.8, uy * (a + 16) - ny * w0 * 0.8, ux * a - nx * w0, uy * a - ny * w0)
  g.closePath()
}

function spoonPath(g: CanvasRenderingContext2D, hx: number, hy: number) {
  handlePath(g, hx, hy)
  g.moveTo(BOWL_A * Math.cos(PHI), BOWL_A * Math.sin(PHI))
  g.ellipse(0, 0, BOWL_A, BOWL_B, PHI, 0, Math.PI * 2)
}
