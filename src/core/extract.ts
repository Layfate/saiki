import { toHex } from './color-space'

export interface ExtractOptions {
  /** How many colors. Default 5. */
  count?: number
  /** Pixels with alpha below this (0–255) are ignored. Default 128. */
  minAlpha?: number
}

export interface ExtractedColor {
  hex: string
  /** Fraction of the counted pixels in this color's cluster, 0–1. */
  share: number
}

function srgbToLinear(c: number): number {
  c /= 255
  return c <= 0.04045
    ? c / 12.92
    : ((c + 0.055) / 1.055) ** 2.4
}

function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/**
 * The dominant colors of an image, by weighted k-means in OKLab.
 *
 * `rgba` is 8-bit RGBA pixel data (e.g. from a canvas or an image decoder).
 * Pixels are first binned at 5 bits per channel, so the cost is one pass over
 * the image plus k-means over at most 32,768 bins. Seeding is deterministic:
 * the same image always gives the same palette. Results are sorted by share.
 */
export function extractPalette(rgba: Uint8Array | Uint8ClampedArray, options: ExtractOptions = {}): ExtractedColor[] {
  const { count = 5, minAlpha = 128 } = options
  if (!Number.isInteger(count) || count < 1)
    throw new RangeError(`saiki: count must be a positive integer (got ${count})`)

  // 1. Histogram: 15-bit bins holding pixel counts and RGB sums.
  const n = new Uint32Array(32768)
  const sr = new Float64Array(32768)
  const sg = new Float64Array(32768)
  const sb = new Float64Array(32768)
  let total = 0
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3]! < minAlpha)
      continue
    const r = rgba[i]!
    const g = rgba[i + 1]!
    const b = rgba[i + 2]!
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    n[k]!++
    sr[k]! += r
    sg[k]! += g
    sb[k]! += b
    total++
  }
  if (!total)
    return []

  // 2. One weighted OKLab point per non-empty bin.
  const pts: number[][] = []
  const w: number[] = []
  for (let k = 0; k < 32768; k++) {
    const c = n[k]!
    if (!c)
      continue
    pts.push(rgbToOklab(sr[k]! / c, sg[k]! / c, sb[k]! / c))
    w.push(c)
  }
  const k = Math.min(count, pts.length)
  const d2 = (p: number[], q: number[]) => (p[0]! - q[0]!) ** 2 + (p[1]! - q[1]!) ** 2 + (p[2]! - q[2]!) ** 2

  // 3. Deterministic k-means++-style seeding: the heaviest bin, then whichever
  //    bin has the largest weight × squared distance to the nearest seed.
  let first = 0
  for (let i = 1; i < pts.length; i++) {
    if (w[i]! > w[first]!)
      first = i
  }
  const centers: number[][] = [
    [...pts[first]!],
  ]
  const minD = pts.map(p => d2(p, centers[0]!))
  while (centers.length < k) {
    let best = -1
    let bestScore = 0
    for (let i = 0; i < pts.length; i++) {
      const s = w[i]! * minD[i]!
      if (s > bestScore) {
        bestScore = s
        best = i
      }
    }
    if (best < 0)
      break
    centers.push([...pts[best]!])
    for (let i = 0; i < pts.length; i++)
      minD[i] = Math.min(minD[i]!, d2(pts[i]!, centers[centers.length - 1]!))
  }

  // 4. Lloyd iterations.
  const assign = new Int32Array(pts.length)
  const mass = Array.from<number>({ length: centers.length }).fill(0)
  for (let iter = 0; iter < 40; iter++) {
    let moved = false
    for (let i = 0; i < pts.length; i++) {
      let bi = 0
      let bd = Infinity
      for (let c = 0; c < centers.length; c++) {
        const d = d2(pts[i]!, centers[c]!)
        if (d < bd) {
          bd = d
          bi = c
        }
      }
      if (assign[i] !== bi) {
        moved = true
        assign[i] = bi
      }
    }
    const sums = centers.map(() => [0, 0, 0])
    mass.fill(0)
    for (let i = 0; i < pts.length; i++) {
      const c = assign[i]!
      const p = pts[i]!
      sums[c]![0]! += p[0]! * w[i]!
      sums[c]![1]! += p[1]! * w[i]!
      sums[c]![2]! += p[2]! * w[i]!
      mass[c]! += w[i]!
    }
    centers.forEach((ctr, c) => {
      if (mass[c]) {
        ctr[0] = sums[c]![0]! / mass[c]!
        ctr[1] = sums[c]![1]! / mass[c]!
        ctr[2] = sums[c]![2]! / mass[c]!
      }
    })
    if (!moved && iter > 0)
      break
  }

  return centers
    .map((c, i) => ({
      hex: toHex({
        mode: 'oklab',
        l: c[0]!,
        a: c[1]!,
        b: c[2]!,
      }),
      share: mass[i]! / total,
    }))
    .filter(c => c.share > 0)
    .sort((a, b) => b.share - a.share)
}
