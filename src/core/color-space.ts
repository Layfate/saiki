// Thin wrapper over culori's tree-shakeable API: register only the modes we use.
import type { Color, Hsl, Hwb, Lab, Oklab, Oklch, Rgb } from 'culori/fn'
import type { Vec3 } from '../types'
import {
  converter,
  parse as culoriParse,
  differenceCiede2000,
  formatHex,
  modeHsl,
  modeHwb,
  modeLab,
  modeLab65,
  modeLch,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeRgb,
  modeXyz50,
  modeXyz65,
  toGamut,
  useMode,
} from 'culori/fn'

useMode(modeRgb)
useMode(modeLrgb)
useMode(modeHsl)
useMode(modeHwb)
useMode(modeXyz50)
useMode(modeXyz65)
useMode(modeLab)
useMode(modeLab65)
useMode(modeLch)
useMode(modeOklab)
useMode(modeOklch)

type Convert<T> = (c: Color) => T

export const toRgb: Convert<Rgb> = converter('rgb')
export const toHsl: Convert<Hsl> = converter('hsl')
export const toHwb: Convert<Hwb> = converter('hwb')
export const toLab: Convert<Lab> = converter('lab')
export const toOklab: Convert<Oklab> = converter('oklab')
export const toOklch: Convert<Oklch> = converter('oklch')
export const deltaE2000: (a: Color, b: Color) => number = differenceCiede2000()

const mapToRgb = toGamut('rgb', 'oklch')

export { culoriParse }

/** How far outside [0, 1] a channel may be and still just be clamped (rounding noise, not real out-of-gamut). */
const CLAMP_SLACK = 0.01

/**
 * Map any culori color into sRGB and return `#RRGGBB`. Colors that are only
 * marginally outside (e.g. from rounded `oklch()` values) are clamped; real
 * out-of-gamut colors are gamut-mapped in OKLCH, preserving hue.
 */
export function toHex(color: object): string {
  const rgb = toRgb(color as Color)
  const near = [rgb.r, rgb.g, rgb.b].every(v => v >= -CLAMP_SLACK && v <= 1 + CLAMP_SLACK)
  return formatHex(near
    ? rgb
    : mapToRgb(color as Rgb)).toUpperCase()
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return {
    mode: 'rgb',
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  }
}

export function hexToOklab(hex: string): Vec3 {
  const c = toOklab(hexToRgb(hex)) as Oklab
  return [c.l, c.a, c.b]
}

export function hexToOklch(hex: string): Oklch {
  return toOklch(hexToRgb(hex)) as Oklch
}

export function oklabVec(c: Oklab): Vec3 {
  return [c.l, c.a, c.b]
}

export function lab65(l: number, a: number, b: number): Lab {
  return { mode: 'lab65', l, a, b } as unknown as Lab
}
