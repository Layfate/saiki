import { deltaE2000, hexToRgb, toHex } from './color-space'
import { toHexColor } from './parse'

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia'

export const CVD_TYPES: readonly CvdType[] = [
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'achromatopsia',
]

type Mat3 = [number, number, number, number, number, number, number, number, number]

/**
 * Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear sRGB.
 * https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
 */
const MACHADO: Record<Exclude<CvdType, 'achromatopsia'>, Mat3> = {
  protanopia: [
    0.152286,
    1.052583,
    -0.204868,
    0.114503,
    0.786281,
    0.099216,
    -0.003882,
    -0.048116,
    1.051998,
  ],
  deuteranopia: [
    0.367322,
    0.860646,
    -0.227968,
    0.280085,
    0.672501,
    0.047413,
    -0.01182,
    0.04294,
    0.968881,
  ],
  tritanopia: [
    1.255528,
    -0.076749,
    -0.178779,
    -0.078411,
    0.930809,
    0.147602,
    0.004733,
    0.691367,
    0.3039,
  ],
}

function toLinear(c: number) {
  return c <= 0.04045
    ? c / 12.92
    : ((c + 0.055) / 1.055) ** 2.4
}
function toGamma(c: number) {
  return c <= 0.0031308
    ? c * 12.92
    : 1.055 * c ** (1 / 2.4) - 0.055
}
const clamp = (c: number) => Math.min(1, Math.max(0, c))

/**
 * How `color` looks with a color vision deficiency. `severity` runs from 0
 * (normal vision) to 1 (full dichromacy, the default) and blends linearly.
 */
export function simulateCvd(color: string, type: CvdType, severity = 1): string {
  const hex = toHexColor(color)
  if (!(severity >= 0 && severity <= 1))
    throw new RangeError(`saiki: severity must be between 0 and 1 (got ${severity})`)
  const { r, g, b } = hexToRgb(hex)
  const lin = [
    toLinear(r),
    toLinear(g),
    toLinear(b),
  ] as const
  let out: [number, number, number]
  if (type === 'achromatopsia') {
    const y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
    out = [y, y, y]
  }
  else {
    const m = MACHADO[type]
    out = [0, 1, 2].map(i => m[i * 3]! * lin[0] + m[i * 3 + 1]! * lin[1] + m[i * 3 + 2]! * lin[2]) as [number, number, number]
  }
  const mixed = out.map((v, i) => clamp(lin[i]! + (v - lin[i]!) * severity))
  return toHex({
    mode: 'rgb',
    r: toGamma(mixed[0]!),
    g: toGamma(mixed[1]!),
    b: toGamma(mixed[2]!),
  })
}

export interface CvdConflict {
  /** Indexes into the input list. */
  a: number
  b: number
  type: CvdType
  /** ΔE2000 between the two simulated colors. */
  deltaE: number
  /** ΔE2000 between the two original colors. */
  normalDeltaE: number
}

/**
 * The deficiencies `cvdConflicts` checks by default. Achromatopsia is left out:
 * it is rare (about 1 in 30,000) and reduces every palette to lightness alone.
 */
export const CVD_DICHROMACIES: readonly CvdType[] = ['protanopia', 'deuteranopia', 'tritanopia']

/** ΔE2000 below which two colors are easy to confuse. */
export const CVD_CONFUSION_THRESHOLD = 8

/**
 * Pairs of colors that are distinct with normal vision but fall below
 * `threshold` (ΔE2000) under protanopia, deuteranopia or tritanopia (or the
 * given `types`). Sorted worst first.
 */
export function cvdConflicts(colors: string[], options: { threshold?: number, types?: readonly CvdType[] } = {}): CvdConflict[] {
  const { threshold = CVD_CONFUSION_THRESHOLD, types = CVD_DICHROMACIES } = options
  const hexes = colors.map(c => toHexColor(c))
  const sims = types.map(t => hexes.map(h => simulateCvd(h, t)))
  const out: CvdConflict[] = []
  const de = (x: string, y: string) => Math.round(deltaE2000(hexToRgb(x), hexToRgb(y)) * 100) / 100
  for (let i = 0; i < hexes.length; i++) {
    for (let j = i + 1; j < hexes.length; j++) {
      const normalDeltaE = de(hexes[i]!, hexes[j]!)
      if (normalDeltaE < threshold)
        continue
      types.forEach((type, ti) => {
        const deltaE = de(sims[ti]![i]!, sims[ti]![j]!)
        if (deltaE < threshold) {
          out.push({
            a: i,
            b: j,
            type,
            deltaE,
            normalDeltaE,
          })
        }
      })
    }
  }
  return out.sort((x, y) => x.deltaE - y.deltaE)
}
