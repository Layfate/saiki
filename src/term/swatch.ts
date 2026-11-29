import type { ColorLevel } from './detect'
import { labelColor } from '../core/contrast'
import { paint } from './ansi'

/**
 * A block of `w` cells painted in `hex`, with optional label text in black
 * or white (picked by APCA). Returns '' without color, so callers never rely
 * on color alone: the hex and name are always printed next to it.
 */
export function swatch(hex: string, level: ColorLevel, w = 6, label = ''): string {
  if (level === 0)
    return ''
  const text = label
    ? ` ${label}`.padEnd(w).slice(0, w)
    : ' '.repeat(w)
  return paint(hex, labelColor(hex), level, text)
}
