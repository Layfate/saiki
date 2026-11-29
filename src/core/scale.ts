import type { Oklch } from 'culori/fn'
import { hexToOklch, toHex } from './color-space'
import { toHexColor } from './parse'

export const SCALE_STEPS = [
  50,
  100,
  200,
  300,
  400,
  500,
  600,
  700,
  800,
  900,
  950,
] as const
export type ScaleStep = typeof SCALE_STEPS[number]

/** Target OKLCH lightness per step, close to Tailwind v4's palette. */
const LIGHTNESS: Record<ScaleStep, number> = {
  50: 0.971,
  100: 0.936,
  200: 0.885,
  300: 0.808,
  400: 0.704,
  500: 0.637,
  600: 0.577,
  700: 0.505,
  800: 0.444,
  900: 0.396,
  950: 0.258,
}

/** Chroma relative to the peak at 500. */
const CHROMA: Record<ScaleStep, number> = {
  50: 0.07,
  100: 0.16,
  200: 0.33,
  300: 0.58,
  400: 0.85,
  500: 1,
  600: 0.97,
  700: 0.86,
  800: 0.73,
  900: 0.6,
  950: 0.45,
}

/** The step whose target lightness is closest to `hex`'s own lightness. */
export function scaleAnchor(color: string): ScaleStep {
  const { l } = hexToOklch(toHexColor(color))
  let best: ScaleStep = 500
  for (const s of SCALE_STEPS) {
    if (Math.abs(LIGHTNESS[s] - l) < Math.abs(LIGHTNESS[best] - l))
      best = s
  }
  return best
}

/**
 * A Tailwind-style 50–950 scale at the input's hue, built in OKLCH.
 * The input itself is placed, unchanged, at the step its lightness is closest to.
 */
export function scale(color: string): Record<ScaleStep, string> {
  const hex = toHexColor(color)
  const base = hexToOklch(hex)
  const anchor = scaleAnchor(hex)
  const peak = (base.c ?? 0) / CHROMA[anchor]
  const out = {} as Record<ScaleStep, string>
  for (const s of SCALE_STEPS) {
    if (s === anchor) {
      out[s] = hex
      continue
    }
    const c: Oklch = {
      mode: 'oklch',
      l: LIGHTNESS[s],
      c: Math.min(0.37, peak * CHROMA[s]),
      h: base.h,
    }
    out[s] = toHex(c)
  }
  return out
}
