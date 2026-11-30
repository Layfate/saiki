import { hexToOklab, hexToOklch, toHex } from './color-space'
import { toHexColor } from './parse'

export type MixSpace = 'oklab' | 'oklch'

export const MIX_SPACES: readonly MixSpace[] = ['oklab', 'oklch']

/** Below this OKLCH chroma a color has no meaningful hue. */
const ACHROMATIC = 0.02

/**
 * Mix two colors: `t = 0` is `a`, `t = 1` is `b`. OKLab (the default) mixes in
 * a straight line, like paint that stays bright; OKLCH keeps chroma up and
 * travels the shorter way around the hue wheel.
 */
export function mix(a: string, b: string, t = 0.5, space: MixSpace = 'oklab'): string {
  const ha = toHexColor(a)
  const hb = toHexColor(b)
  if (!(t >= 0 && t <= 1))
    throw new RangeError(`saiki: mix ratio must be between 0 and 1 (got ${t})`)
  if (t === 0)
    return ha
  if (t === 1)
    return hb
  const lerp = (x: number, y: number) => x + (y - x) * t
  if (space === 'oklab') {
    const [l1, a1, b1] = hexToOklab(ha)
    const [l2, a2, b2] = hexToOklab(hb)
    return toHex({
      mode: 'oklab',
      l: lerp(l1, l2),
      a: lerp(a1, a2),
      b: lerp(b1, b2),
    })
  }
  const ca = hexToOklch(ha)
  const cb = hexToOklch(hb)
  // A gray borrows the other color's hue, so white→red doesn't detour through magenta.
  let h1 = (ca.c ?? 0) < ACHROMATIC
    ? cb.h
    : ca.h
  let h2 = (cb.c ?? 0) < ACHROMATIC
    ? ca.h
    : cb.h
  h1 ??= 0
  h2 ??= h1
  let dh = h2 - h1
  if (dh > 180)
    dh -= 360
  else if (dh < -180)
    dh += 360
  return toHex({
    mode: 'oklch',
    l: lerp(ca.l, cb.l),
    c: lerp(ca.c ?? 0, cb.c ?? 0),
    h: (h1 + dh * t + 360) % 360,
  })
}

/** `steps` evenly spaced colors from `a` to `b`, both included. */
export function gradient(a: string, b: string, steps = 5, space: MixSpace = 'oklab'): string[] {
  if (!Number.isInteger(steps) || steps < 2)
    throw new RangeError(`saiki: gradient needs at least 2 steps (got ${steps})`)
  return Array.from({ length: steps }, (_, i) => mix(a, b, i / (steps - 1), space))
}
