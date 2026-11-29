import { hexToRgb } from './color-space'
import { toHexColor } from './parse'

export interface ContrastResult {
  /** WCAG 2.x contrast ratio, 1–21. */
  wcag: number
  /** APCA Lc (APCA-W3 0.1.9). Positive = dark text on light bg, negative = light on dark. */
  apca: number
  /** WCAG AA for normal text (≥ 4.5). */
  aa: boolean
  /** WCAG AA for large text (≥ 3). */
  aaLarge: boolean
  /** WCAG AAA for normal text (≥ 7). */
  aaa: boolean
  /** WCAG AAA for large text (≥ 4.5). */
  aaaLarge: boolean
}

function linear(c: number): number {
  return c <= 0.04045
    ? c / 12.92
    : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance. */
export function luminance(color: string): number {
  const { r, g, b } = hexToRgb(toHexColor(color))
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

export function wcagRatio(fg: string, bg: string): number {
  const a = luminance(fg)
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// APCA-W3 0.1.9 constants (0.0.98G-4g)
const A = {
  mainTRC: 2.4,
  sRco: 0.2126729,
  sGco: 0.7151522,
  sBco: 0.072175,
  normBG: 0.56,
  normTXT: 0.57,
  revTXT: 0.62,
  revBG: 0.65,
  blkThrs: 0.022,
  blkClmp: 1.414,
  scaleBoW: 1.14,
  scaleWoB: 1.14,
  loBoWoffset: 0.027,
  loWoBoffset: 0.027,
  deltaYmin: 0.0005,
  loClip: 0.1,
}

function apcaY(color: string): number {
  const { r, g, b } = hexToRgb(toHexColor(color))
  return A.sRco * r ** A.mainTRC + A.sGco * g ** A.mainTRC + A.sBco * b ** A.mainTRC
}

function clampBlack(y: number): number {
  return y > A.blkThrs
    ? y
    : y + (A.blkThrs - y) ** A.blkClmp
}

/** APCA lightness contrast (Lc) of text `fg` on background `bg`. */
export function apcaContrast(fg: string, bg: string): number {
  const txtY = clampBlack(apcaY(fg))
  const bgY = clampBlack(apcaY(bg))
  if (Math.abs(bgY - txtY) < A.deltaYmin)
    return 0
  let out: number
  if (bgY > txtY) {
    const sapc = (bgY ** A.normBG - txtY ** A.normTXT) * A.scaleBoW
    out = sapc < A.loClip
      ? 0
      : sapc - A.loBoWoffset
  }
  else {
    const sapc = (bgY ** A.revBG - txtY ** A.revTXT) * A.scaleWoB
    out = sapc > -A.loClip
      ? 0
      : sapc + A.loWoBoffset
  }
  return out * 100
}

/** WCAG 2.x ratio plus APCA Lc for text `fg` on background `bg`. */
export function contrast(fg: string, bg: string): ContrastResult {
  const wcag = Math.round(wcagRatio(fg, bg) * 100) / 100
  const raw = wcagRatio(fg, bg)
  return {
    wcag,
    apca: Math.round(apcaContrast(fg, bg) * 10) / 10,
    aa: raw >= 4.5,
    aaLarge: raw >= 3,
    aaa: raw >= 7,
    aaaLarge: raw >= 4.5,
  }
}

/** Black or white, whichever reads better on `bg` by APCA. */
export function labelColor(bg: string): '#000000' | '#FFFFFF' {
  return Math.abs(apcaContrast('#000000', bg)) >= Math.abs(apcaContrast('#FFFFFF', bg))
    ? '#000000'
    : '#FFFFFF'
}
