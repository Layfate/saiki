import type { Oklch } from 'culori/fn'
import type { Collection, NamedColor } from '../types'
import { hexToOklch, toHex } from './color-space'
import { nearest } from './nearest'
import { toHexColor } from './parse'

export type PaletteScheme = 'complementary' | 'analogous' | 'triadic' | 'tetradic' | 'split' | 'mono'

export const PALETTE_SCHEMES: readonly PaletteScheme[] = [
  'complementary',
  'analogous',
  'triadic',
  'tetradic',
  'split',
  'mono',
]

export interface PaletteOptions {
  /** Replace each generated color with its nearest named color. */
  snap?: boolean
  /** Collections to snap to (required when `snap` is true). */
  collections?: Collection[]
}

export interface PaletteEntry {
  hex: string
  /** Nearest named color (present when snapping). */
  named?: NamedColor
  deltaE?: number
}

const ROTATIONS: Record<Exclude<PaletteScheme, 'mono'>, number[]> = {
  complementary: [0, 180],
  analogous: [-30, 0, 30],
  triadic: [0, 120, 240],
  tetradic: [0, 90, 180, 270],
  split: [0, 150, 210],
}

/**
 * Color harmonies built by rotating hue in OKLCH, gamut-mapped back into sRGB.
 * `mono` varies lightness at a fixed hue instead.
 */
export function palette(color: string, scheme: PaletteScheme, options: PaletteOptions = {}): PaletteEntry[] {
  const hex = toHexColor(color)
  const base = hexToOklch(hex)
  const h = base.h ?? 0
  // `null` marks the input color itself, which is kept exact.
  let colors: (Oklch | null)[]
  if (scheme === 'mono') {
    const ls = [-0.3, -0.15, 0.15, 0.3]
      .map(o => Math.min(0.97, Math.max(0.12, base.l + o)))
      .filter(l => Math.abs(l - base.l) > 0.04)
    const below = [
      ...new Set(ls.filter(l => l < base.l)),
    ].sort((x, y) => x - y)
    const above = [
      ...new Set(ls.filter(l => l > base.l)),
    ].sort((x, y) => x - y)
    colors = [
      ...below.map(l => ({ ...base, l })),
      null,
      ...above.map(l => ({ ...base, l })),
    ]
  }
  else {
    colors = ROTATIONS[scheme].map(d => d === 0
      ? null
      : { ...base, h: (h + d + 360) % 360 })
  }
  return colors.map((c) => {
    const out = c === null
      ? hex
      : toHex(c)
    if (!options.snap)
      return { hex: out }
    const [m] = nearest(out, { collections: options.collections ?? [], k: 1 })
    return m
      ? { hex: m.color.hex, named: m.color, deltaE: m.deltaE }
      : { hex: out }
  })
}
