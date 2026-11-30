import type { ContrastResult } from '../core/contrast'
import type { ColorFormat, NamedColor, NearestMatch } from '../types'
import type { Ctx } from './context'
import { format } from '../core/format'
import { bold, dim, fg } from '../term/ansi'
import { swatch } from '../term/swatch'

/** Primary and secondary display names, honoring `--lang`. */
export function displayNames(c: NamedColor, lang: 'en' | 'native'): [string, string] {
  if (c.romanized) {
    // The English gloss rides along with the secondary name: `Sakura  桜 · Cherry blossom`.
    const gloss = c.en && c.en !== c.romanized
      ? ` · ${c.en}`
      : ''
    return lang === 'native'
      ? [c.name, c.romanized + gloss]
      : [c.romanized, c.name + gloss]
  }
  if (c.en && c.en !== c.name) {
    return lang === 'native'
      ? [c.name, c.en]
      : [c.en, c.name]
  }
  return [c.name, '']
}

export function primaryName(c: NamedColor, lang: 'en' | 'native' = 'en'): string {
  return displayNames(c, lang)[0]
}

/** Row cells for one named color: swatch, value, names, collection, extra. */
export function colorRow(ctx: Ctx, c: NamedColor, extra?: string): string[] {
  const [a, b] = displayNames(c, ctx.lang)
  return [
    swatch(c.hex, ctx.level),
    format(c.hex, ctx.format),
    bold(ctx.level, a),
    b,
    dim(ctx.level, c.collection),
    extra ?? dim(ctx.level, c.tags?.[0] ?? ''),
  ]
}

export function nearestRow(ctx: Ctx, m: NearestMatch): string[] {
  return colorRow(ctx, m.color, dim(ctx.level, `ΔE ${m.deltaE.toFixed(2)}`))
}

/** JSON shape for a named color: everything but the internal OKLab vector, plus the formatted value. */
export function colorJson(c: NamedColor, fmt: ColorFormat): Record<string, unknown> {
  const { oklab: _oklab, ...rest } = c
  return {
    ...rest,
    value: format(c.hex, fmt),
  }
}

export function badge(ctx: Ctx, r: ContrastResult): string {
  const label = r.aaa
    ? 'AAA'
    : r.aa
      ? 'AA'
      : r.aaLarge ? 'AA-large' : 'fail'
  const color = r.aa
    ? '#22C55E'
    : r.aaLarge ? '#EAB308' : '#EF4444'
  return fg(color, ctx.level, label)
}

export function check(ctx: Ctx, ok: boolean): string {
  return ok
    ? fg('#22C55E', ctx.level, '✓')
    : fg('#EF4444', ctx.level, '✗')
}
