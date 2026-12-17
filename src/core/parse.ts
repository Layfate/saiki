import { culoriParse, hexToRgb, toHex } from './color-space'

const HEX_RE = /^#?([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
const FUNC_RE = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i
const CMYK_RE = /^(?:device-)?cmyk\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)\s*\)$/i

export interface ParseOptions {
  /**
   * Accept bare hex without `#` (`3a7bd5`). Default `true`.
   * When `'digits'`, bare hex is only accepted if it contains a digit,
   * so words like `facade` or `bead` stay searchable as names.
   */
  bareHex?: boolean | 'digits'
  /** Accept CSS named colors (`rebeccapurple`). Default `false`. */
  cssNames?: boolean
}

function expandHex(h: string): string {
  if (h.length === 3 || h.length === 4) {
    h = [
      ...h.slice(0, 3),
    ].map(c => c + c).join('')
  }
  return `#${h.slice(0, 6).toUpperCase()}`
}

function cmykPart(s: string): number {
  const v = Number.parseFloat(s)
  return s.endsWith('%') || v > 1
    ? v / 100
    : v
}

/**
 * Parse a color string into an uppercase `#RRGGBB`, or `null` if it isn't a color.
 * Accepts hex (with or without `#`), `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`,
 * `oklab()`, `oklch()`, `color()`, and `cmyk()`. Alpha is dropped; out-of-gamut
 * colors are mapped into sRGB in OKLCH.
 */
export function parse(input: string, options: ParseOptions = {}): string | null {
  const { bareHex = true, cssNames = false } = options
  const s = input.trim()
  if (!s)
    return null

  const hex = HEX_RE.exec(s)
  if (hex) {
    const hasHash = s.startsWith('#')
    if (hasHash || bareHex === true || (bareHex === 'digits' && /\d/.test(hex[1]!)))
      return expandHex(hex[1]!)
    return null
  }

  const cmyk = CMYK_RE.exec(s)
  if (cmyk) {
    const [c, m, y, k] = cmyk.slice(1).map(cmykPart) as [number, number, number, number]
    return toHex({
      mode: 'rgb',
      r: (1 - c) * (1 - k),
      g: (1 - m) * (1 - k),
      b: (1 - y) * (1 - k),
    })
  }

  if (FUNC_RE.test(s) || (cssNames && /^[a-z]+$/i.test(s))) {
    const c = culoriParse(s.toLowerCase())
    if (c)
      return toHex(c)
  }
  return null
}

/** Opacity (0–1) of a color string that `parse()` accepts. `1` when it has no alpha. */
export function parseAlpha(input: string): number {
  const s = input.trim().toLowerCase()
  const hex = HEX_RE.exec(s)
  const alpha = culoriParse(hex
    ? `#${hex[1]}`
    : s)?.alpha ?? 1
  return Math.min(1, Math.max(0, alpha))
}

/**
 * Normalize any accepted color string (`#fff`, `rgb(...)`, `oklch(...)`, CSS names)
 * to `#RRGGBB`. Throws a `TypeError` for anything else.
 */
export function toHexColor(input: string): string {
  if (/^#[\da-f]{6}$/i.test(input))
    return input.toUpperCase()
  const hex = parse(input, { cssNames: true })
  if (!hex)
    throw new TypeError(`saiki: "${input}" is not a valid color`)
  return hex
}

/** True if the string is syntactically a color literal (not a name). */
export function isColorLiteral(input: string): boolean {
  return parse(input, { bareHex: 'digits' }) !== null
}

export { hexToRgb }
