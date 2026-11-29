import type { ColorFormat } from '../types'
import type { ContrastResult } from './contrast'
import { hexToOklab, toHex } from './color-space'
import { contrast } from './contrast'
import { formatAll } from './format'
import { toHexColor } from './parse'

export interface ColorInfo {
  hex: string
  formats: Record<ColorFormat, string>
  onWhite: ContrastResult
  onBlack: ContrastResult
  /** Lighter mixes toward white, in OKLab (20%, 40%, 60%, 80%). */
  tints: string[]
  /** Darker mixes toward black, in OKLab (20%, 40%, 60%, 80%). */
  shades: string[]
}

function mix(hex: string, toward: [number, number, number], t: number): string {
  const [l, a, b] = hexToOklab(hex)
  return toHex({
    mode: 'oklab',
    l: l + (toward[0] - l) * t,
    a: a + (toward[1] - a) * t,
    b: b + (toward[2] - b) * t,
  })
}

const STEPS = [0.2, 0.4, 0.6, 0.8]

/** Every format, contrast against white and black, plus tints and shades. */
export function info(color: string): ColorInfo {
  const hex = toHexColor(color)
  return {
    hex,
    formats: formatAll(hex),
    onWhite: contrast(hex, '#FFFFFF'),
    onBlack: contrast(hex, '#000000'),
    tints: STEPS.map(t => mix(hex, [1, 0, 0], t)),
    shades: STEPS.map(t => mix(hex, [0, 0, 0], t)),
  }
}
