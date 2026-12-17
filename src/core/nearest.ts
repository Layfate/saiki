import type { Collection, NamedColor, NearestMatch, Vec3 } from '../types'
import { deltaE2000, hexToOklab, hexToRgb } from './color-space'
import { toHexColor } from './parse'

export interface NearestOptions {
  collections: Collection[]
  /** How many matches. Default 5. */
  k?: number
}

/**
 * Nearest named colors to `hex`: a brute-force OKLab scan picks the
 * closest candidates, which are then re-ranked by CIEDE2000.
 */
export function nearest(color: string, options: NearestOptions): NearestMatch[] {
  const { collections, k = 5 } = options
  const hex = toHexColor(color)
  if (k <= 0)
    return []
  const [l, a, b] = hexToOklab(hex)
  // OKLab and ΔE2000 disagree most on dark and very saturated colors, so even
  // k = 1 needs a wide pool. In random tests this size matched a full ΔE2000 scan
  // for k ≤ 10, and all but ~0.1% of the time at k = 20.
  const pool = 128 + k * 8
  // Keep a small sorted candidate list instead of sorting all ~1,350 colors.
  const cand: { color: NamedColor, d: number }[] = []
  for (const c of collections) {
    for (const color of c.colors) {
      const o: Vec3 = color.oklab
      const d = (o[0] - l) ** 2 + (o[1] - a) ** 2 + (o[2] - b) ** 2
      if (cand.length < pool || d < cand[cand.length - 1]!.d) {
        let i = cand.length
        while (i > 0 && cand[i - 1]!.d > d) i--
        cand.splice(i, 0, { color, d })
        if (cand.length > pool)
          cand.pop()
      }
    }
  }
  const target = hexToRgb(hex)
  return cand
    .map(({ color }) => ({ color, deltaE: Math.round(deltaE2000(target, hexToRgb(color.hex)) * 100) / 100 }))
    .sort((x, y) => x.deltaE - y.deltaE)
    .slice(0, k)
}
