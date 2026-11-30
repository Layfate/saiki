import type { Oklch } from 'culori/fn'
import type { Collection, NamedColor } from '../types'
import { deltaE2000, hexToOklch, hexToRgb, toHex } from './color-space'
import { apcaContrast, wcagRatio } from './contrast'
import { toHexColor } from './parse'

export interface ContrastTarget {
  /** `wcag` compares the 2.x ratio, `apca` compares |Lc|. */
  metric: 'wcag' | 'apca'
  /** Minimum ratio (e.g. 4.5) or minimum |Lc| (e.g. 60). */
  min: number
}

export interface ContrastFix {
  /** The adjusted color, `#RRGGBB`. Equal to the input when it already passes. */
  hex: string
  /** Which way the lightness moved. `none` when the input already passes. */
  direction: 'lighter' | 'darker' | 'none'
  /** CIEDE2000 distance from the input. */
  deltaE: number
}

const NAMED_TARGETS: Record<string, ContrastTarget> = {
  'aa': { metric: 'wcag', min: 4.5 },
  'aa-large': { metric: 'wcag', min: 3 },
  'aaa': { metric: 'wcag', min: 7 },
  'aaa-large': { metric: 'wcag', min: 4.5 },
}

/**
 * Parse a contrast target: `aa`, `aa-large`, `aaa`, `aaa-large`, a WCAG ratio
 * (`4.5`, `4.5:1`) or an APCA level (`lc60`, `Lc 75`). Returns `null` if it isn't one.
 */
export function parseContrastTarget(input: string): ContrastTarget | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '')
  if (NAMED_TARGETS[s])
    return NAMED_TARGETS[s]
  const lc = /^lc(\d+(?:\.\d+)?)$/.exec(s)
  if (lc) {
    const min = Number(lc[1])
    return min > 0 && min <= 106
      ? { metric: 'apca', min }
      : null
  }
  const ratio = /^(\d+(?:\.\d+)?)(?::1)?$/.exec(s)
  if (ratio) {
    const min = Number(ratio[1])
    return min >= 1 && min <= 21
      ? { metric: 'wcag', min }
      : null
  }
  return null
}

/** True if text `fg` on `bg` meets `target`. */
export function meetsTarget(fg: string, bg: string, target: ContrastTarget): boolean {
  return target.metric === 'wcag'
    ? wcagRatio(fg, bg) >= target.min
    : Math.abs(apcaContrast(fg, bg)) >= target.min
}

function withLightness(base: Oklch, l: number): string {
  return toHex({ ...base, l })
}

/**
 * Binary search for the lightness closest to `from` (moving toward `to`) that
 * passes. Assumes the far end passes; returns the passing hex closest to `from`.
 */
function searchLightness(base: Oklch, from: number, to: number, passes: (hex: string) => boolean): string {
  let fail = from
  let pass = to
  for (let i = 0; i < 24; i++) {
    const mid = (fail + pass) / 2
    if (passes(withLightness(base, mid)))
      pass = mid
    else fail = mid
  }
  return withLightness(base, pass)
}

/**
 * Adjust `color`'s OKLCH lightness, keeping its hue and as much chroma as fits
 * in sRGB, until it meets `target` against `other`. Tries both directions and
 * returns the smaller change, or `null` if no lightness works (e.g. 21:1 on gray).
 *
 * `role` says which side of the pair `color` is: `fg` (text, the default) or `bg`.
 * It matters for APCA, which isn't symmetric.
 */
export function fixContrast(color: string, other: string, target: ContrastTarget, role: 'fg' | 'bg' = 'fg'): ContrastFix | null {
  const hex = toHexColor(color)
  const otherHex = toHexColor(other)
  const passes = (h: string) => role === 'fg'
    ? meetsTarget(h, otherHex, target)
    : meetsTarget(otherHex, h, target)
  if (passes(hex))
    return { hex, direction: 'none', deltaE: 0 }

  const base = hexToOklch(hex)
  const l = base.l
  const candidates: ContrastFix[] = []
  for (const [direction, end] of [
    ['lighter', 1],
    ['darker', 0],
  ] as const) {
    if (!passes(withLightness(base, end)))
      continue
    const found = searchLightness(base, l, end, passes)
    candidates.push({
      hex: found,
      direction,
      deltaE: Math.round(deltaE2000(hexToRgb(hex), hexToRgb(found)) * 100) / 100,
    })
  }
  candidates.sort((a, b) => a.deltaE - b.deltaE)
  return candidates[0] ?? null
}

export interface PassingNamedOptions {
  collections: Collection[]
  /** How many. Default 3. */
  k?: number
  /** Which side of the pair the named colors replace. Default `fg`. */
  role?: 'fg' | 'bg'
}

/** Named colors closest to `color` (ΔE2000) that meet `target` against `other`. */
export function passingNamed(color: string, other: string, target: ContrastTarget, options: PassingNamedOptions): { color: NamedColor, deltaE: number }[] {
  const { collections, k = 3, role = 'fg' } = options
  const ref = hexToRgb(toHexColor(color))
  const otherHex = toHexColor(other)
  const out: { color: NamedColor, deltaE: number }[] = []
  const seen = new Set<string>()
  for (const c of collections) {
    for (const named of c.colors) {
      // Aliases like css dimgray/dimgrey would only repeat the same suggestion.
      if (seen.has(named.hex))
        continue
      const ok = role === 'fg'
        ? meetsTarget(named.hex, otherHex, target)
        : meetsTarget(otherHex, named.hex, target)
      if (ok) {
        seen.add(named.hex)
        out.push({ color: named, deltaE: Math.round(deltaE2000(ref, hexToRgb(named.hex)) * 100) / 100 })
      }
    }
  }
  return out.sort((a, b) => a.deltaE - b.deltaE).slice(0, k)
}
