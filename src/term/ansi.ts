import type { Vec3 } from '../types'
import type { ColorLevel } from './detect'
import { hexToOklab } from '../core/color-space'

const ESC = '\x1B['
export const RESET = `${ESC}0m`

// xterm's default ANSI-16 palette.
const ANSI16 = [
  '#000000',
  '#CD0000',
  '#00CD00',
  '#CDCD00',
  '#0000EE',
  '#CD00CD',
  '#00CDCD',
  '#E5E5E5',
  '#7F7F7F',
  '#FF0000',
  '#00FF00',
  '#FFFF00',
  '#5C5CFF',
  '#FF00FF',
  '#00FFFF',
  '#FFFFFF',
]

function hex2(n: number) {
  return n.toString(16).padStart(2, '0')
}

/** xterm-256 entries 16–255 (the 6×6×6 cube and the gray ramp); 0–15 vary by theme. */
const XTERM256: string[] = (() => {
  const out: string[] = []
  const steps = [0, 95, 135, 175, 215, 255]
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++)
        out.push(`#${hex2(steps[r]!)}${hex2(steps[g]!)}${hex2(steps[b]!)}`)
    }
  }
  for (let i = 0; i < 24; i++) {
    const v = 8 + i * 10
    out.push(`#${hex2(v)}${hex2(v)}${hex2(v)}`)
  }
  return out
})()

let lab16: Vec3[] | undefined
let lab256: Vec3[] | undefined
const cache = new Map<string, number>()

function nearestIndex(hex: string, table: Vec3[]): number {
  const [l, a, b] = hexToOklab(hex)
  let best = 0
  let bestD = Infinity
  table.forEach(([tl, ta, tb], i) => {
    const d = (tl - l) ** 2 + (ta - a) ** 2 + (tb - b) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

/** Nearest ANSI-16 index (0–15) by OKLab distance. */
export function toAnsi16(hex: string): number {
  const key = `16${hex}`
  let v = cache.get(key)
  if (v === undefined) {
    lab16 ??= ANSI16.map(hexToOklab)
    v = nearestIndex(hex, lab16)
    cache.set(key, v)
  }
  return v
}

/** Nearest xterm-256 index (16–255) by OKLab distance. */
export function toAnsi256(hex: string): number {
  const key = `256${hex}`
  let v = cache.get(key)
  if (v === undefined) {
    lab256 ??= XTERM256.map(hexToOklab)
    v = 16 + nearestIndex(hex, lab256)
    cache.set(key, v)
  }
  return v
}

function rgbOf(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function sgr(hex: string, level: ColorLevel, bg: boolean): string {
  if (level === 0)
    return ''
  if (level === 3)
    return `${ESC}${bg ? 48 : 38};2;${rgbOf(hex).join(';')}m`
  if (level === 2)
    return `${ESC}${bg ? 48 : 38};5;${toAnsi256(hex)}m`
  const i = toAnsi16(hex)
  const base = i < 8
    ? (bg ? 40 : 30)
    : (bg ? 100 : 90)
  return `${ESC}${base + (i % 8)}m`
}

export function fg(hex: string, level: ColorLevel, text: string): string {
  return level
    ? `${sgr(hex, level, false)}${text}${RESET}`
    : text
}

export function bg(hex: string, level: ColorLevel, text: string): string {
  return level
    ? `${sgr(hex, level, true)}${text}${RESET}`
    : text
}

/** Background + foreground in one span. */
export function paint(bgHex: string, fgHex: string, level: ColorLevel, text: string): string {
  return level
    ? `${sgr(bgHex, level, true)}${sgr(fgHex, level, false)}${text}${RESET}`
    : text
}

export function bold(level: ColorLevel, text: string): string {
  return level
    ? `${ESC}1m${text}${ESC}22m`
    : text
}

export function dim(level: ColorLevel, text: string): string {
  return level
    ? `${ESC}2m${text}${ESC}22m`
    : text
}

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1B\[[\d;?]*[A-Z]/gi

export function stripAnsi(s: string): string {
  return s.replace(ANSI_RE, '')
}

function isWide(cp: number): boolean {
  return (cp >= 0x1100 && cp <= 0x115F)
    || (cp >= 0x2E80 && cp <= 0x303E)
    || (cp >= 0x3041 && cp <= 0x33FF)
    || (cp >= 0x3400 && cp <= 0x4DBF)
    || (cp >= 0x4E00 && cp <= 0x9FFF)
    || (cp >= 0xA000 && cp <= 0xA4CF)
    || (cp >= 0xAC00 && cp <= 0xD7A3)
    || (cp >= 0xF900 && cp <= 0xFAFF)
    || (cp >= 0xFE30 && cp <= 0xFE4F)
    || (cp >= 0xFF00 && cp <= 0xFF60)
    || (cp >= 0xFFE0 && cp <= 0xFFE6)
    || (cp >= 0x1F300 && cp <= 0x1F64F)
    || (cp >= 0x20000 && cp <= 0x3FFFD)
}

/** Terminal display width: ANSI stripped, CJK counted as 2 columns. */
export function width(s: string): number {
  let w = 0
  for (const ch of stripAnsi(s)) {
    const cp = ch.codePointAt(0)!
    if (cp < 0x20 || (cp >= 0x300 && cp <= 0x36F))
      continue
    w += isWide(cp)
      ? 2
      : 1
  }
  return w
}

export function padEnd(s: string, w: number): string {
  return s + ' '.repeat(Math.max(0, w - width(s)))
}

/** Truncate to a display width, adding an ellipsis if cut. ANSI-free input only. */
export function truncate(s: string, w: number): string {
  if (width(s) <= w)
    return s
  let out = ''
  let cur = 0
  for (const ch of s) {
    const cw = width(ch)
    if (cur + cw > w - 1)
      break
    out += ch
    cur += cw
  }
  return `${out}…`
}
