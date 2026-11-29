import type { Hsl, Hwb, Lab, Oklch } from 'culori/fn'
import type { ColorFormat } from '../types'
import { hexToRgb, toHsl, toHwb, toLab, toOklch } from './color-space'
import { toHexColor } from './parse'

function r(n: number, digits: number): string {
  if (!Number.isFinite(n))
    n = 0
  const f = 10 ** digits
  const v = Math.round(n * f) / f
  // Avoid "-0"
  return String(Object.is(v, -0)
    ? 0
    : v)
}

function hue(h: number | undefined, digits = 1): string {
  if (h === undefined || Number.isNaN(h))
    return '0'
  return r(((h % 360) + 360) % 360, digits)
}

/**
 * Format a `#RRGGBB` color. Output uses modern CSS space-separated syntax and
 * carries enough precision to round-trip through `parse()` within one 8-bit step.
 */
export function format(color: string, to: ColorFormat = 'hex'): string {
  const hex = toHexColor(color)
  const rgb = hexToRgb(hex)
  switch (to) {
    case 'hex':
      return hex
    case 'rgb':
      return `rgb(${Math.round(rgb.r * 255)} ${Math.round(rgb.g * 255)} ${Math.round(rgb.b * 255)})`
    case 'hsl': {
      const c = toHsl(rgb) as Hsl
      return `hsl(${hue(c.h)} ${r((c.s ?? 0) * 100, 1)}% ${r(c.l * 100, 1)}%)`
    }
    case 'hwb': {
      const c = toHwb(rgb) as Hwb
      return `hwb(${hue(c.h)} ${r(c.w * 100, 1)}% ${r(c.b * 100, 1)}%)`
    }
    case 'lab': {
      const c = toLab(rgb) as Lab
      return `lab(${r(c.l, 2)} ${r(c.a, 2)} ${r(c.b, 2)})`
    }
    case 'oklch': {
      const c = toOklch(rgb) as Oklch
      const chroma = c.c < 0.00005
        ? 0
        : c.c
      return `oklch(${r(c.l, 4)} ${r(chroma, 4)} ${chroma === 0
        ? '0'
        : hue(c.h, 2)})`
    }
    case 'cmyk': {
      const k = 1 - Math.max(rgb.r, rgb.g, rgb.b)
      if (k >= 1)
        return 'cmyk(0% 0% 0% 100%)'
      const p = (v: number) => `${r(((1 - v - k) / (1 - k)) * 100, 1)}%`
      return `cmyk(${p(rgb.r)} ${p(rgb.g)} ${p(rgb.b)} ${r(k * 100, 1)}%)`
    }
  }
}

/** All formats at once. */
export function formatAll(color: string): Record<ColorFormat, string> {
  const hex = toHexColor(color)
  return {
    hex: format(hex, 'hex'),
    rgb: format(hex, 'rgb'),
    hsl: format(hex, 'hsl'),
    hwb: format(hex, 'hwb'),
    lab: format(hex, 'lab'),
    oklch: format(hex, 'oklch'),
    cmyk: format(hex, 'cmyk'),
  }
}
