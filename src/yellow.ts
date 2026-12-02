// Every second melon is a yellow-fleshed one (spec 7): the same model, yellow flesh and brown seeds.
// A lazy chunk; if it fails to load the next melon is simply red again.
import type { Pal } from './flesh'

export const YELLOW: Pal = { body: [244, 196, 48], pale: [250, 228, 160], pink: [250, 240, 214], seed: [92, 56, 28], juice: [214, 150, 20] }
