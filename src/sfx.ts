// The Middle Scoop's sounds (spec 6), all synthesised. A quiet toy.
import { audio } from './engine/AudioEngine'

let wet: { set(freq: number, gain: number): void } | null = null
let rind: { set(freq: number, gain: number): void } | null = null
let rindHum: { set(gain: number): void } | null = null
let grainDebt = 0

export function unlock() {
  audio.unlock()
  if (!wet && audio.ctx) {
    wet = audio.noiseLoop(0.7)
    rind = audio.noiseLoop(4)
    rindHum = audio.hum(160)
  }
}

/** the edge of the spoon goes in */
export function bite() {
  audio.noise({ dur: 0.06, gain: 0.14, filter: 'bandpass', freq: 1800, q: 1 })
}

/** while carving: grains of noise (20–60 a second with speed) over a low wet layer; v in px/s, 0 stops */
export function carve(v: number, dt: number) {
  const k = Math.min(1, v / 520)
  wet?.set(300, 0.09 * k)
  if (v <= 1) return
  grainDebt += (20 + 40 * k) * dt
  while (grainDebt >= 1) {
    grainDebt -= 1
    audio.noise({ dur: 0.004 + Math.random() * 0.004, gain: 0.05 + 0.06 * k, filter: 'bandpass', freq: 2000 + Math.random() * 3000, q: 1.2, delay: Math.random() * dt })
  }
}

export function carveStop() {
  wet?.set(300, 0)
  grainDebt = 0
}

/** a small suck as the spoon comes up */
export function lift() {
  audio.tone({ freq: 300, freqEnd: 120, dur: 0.06, gain: 0.12 })
}

/** two crunches 90 ms apart */
export function eat() {
  audio.noise({ dur: 0.05, gain: 0.22, filter: 'lowpass', freq: 1200 })
  audio.noise({ dur: 0.05, gain: 0.2, filter: 'lowpass', freq: 1100, delay: 0.09 })
}

/** a breath, then a ping on the enamel when it lands (after `fly` s) */
export function seed(fly: number) {
  audio.noise({ dur: 0.07, gain: 0.05, filter: 'bandpass', freq: 900, q: 0.7 })
  audio.tone({ freq: 2200, dur: 0.04, gain: 0.07, delay: fly })
}

/** a seed that misses the plate: one tick on the mat, then nothing */
export function tick(delay: number) {
  audio.noise({ dur: 0.012, gain: 0.08, filter: 'highpass', freq: 2500, delay })
}

/** the spoon skidding on the rind: on while s > 0 */
export function skid(s: number) {
  rind?.set(900, 0.12 * s)
  rindHum?.set(0.04 * s)
}

/** a knock on the melon: low sine with a soft click; 90 Hz louder for a new melon */
export function knock(freq: number, gain = 0.22) {
  audio.tone({ freq, dur: 0.18, gain, attack: 0.002 })
  audio.noise({ dur: 0.008, gain: 0.05, filter: 'bandpass', freq: 3000, q: 1 })
}

export function juice() {
  audio.tone({ freq: 500, dur: 0.03, gain: 0.04 })
}

/** the last scrape round the inside */
export function scrape() {
  audio.noise({ dur: 0.6, gain: 0.05, filter: 'bandpass', freq: 3200, freqEnd: 2400, q: 1.5, attack: 0.05 })
}
