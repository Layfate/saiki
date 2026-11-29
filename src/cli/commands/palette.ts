import type { PaletteScheme } from '../../core/palette'
import type { Ctx } from '../context'
import { format } from '../../core/format'
import { nearest } from '../../core/nearest'
import { palette, PALETTE_SCHEMES } from '../../core/palette'
import { bold, dim } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson, resolveColor } from '../context'
import { CliError } from '../errors'
import { colorJson, primaryName } from '../render'

export async function runPalette(ctx: Ctx, input: string, opts: { scheme?: string, snap?: boolean }): Promise<void> {
  const scheme = (opts.scheme ?? 'analogous') as PaletteScheme
  if (!PALETTE_SCHEMES.includes(scheme))
    throw new CliError(`--scheme must be one of ${PALETTE_SCHEMES.join(', ')} (got "${opts.scheme}")`)
  const r = resolveColor(ctx, input)
  const entries = palette(r.hex, scheme, { snap: !!opts.snap, collections: ctx.collections })
    // Without --snap, still annotate each color with its nearest name.
    .map(e => e.named
      ? e
      : {
          ...e,
          ...(([m]) => m
            ? { named: m.color, deltaE: m.deltaE }
            : {})(nearest(e.hex, { collections: ctx.collections, k: 1 })),
        })
  const values = entries.map(e => format(e.hex, ctx.format))

  if (ctx.json) {
    printJson(ctx, 'palette', {
      input: r.input,
      hex: r.hex,
      scheme,
      snap: !!opts.snap,
      colors: entries.map((e, i) => ({
        hex: e.hex,
        value: values[i],
        nearest: e.named
          ? {
              ...colorJson(e.named, ctx.format),
              deltaE: e.deltaE,
            }
          : null,
      })),
    })
  }
  else {
    const L = ctx.level
    const strip = L
      ? `  ${entries.map(e => swatch(e.hex, L, 8)).join('')}\n\n`
      : ''
    ctx.out(`\n  ${bold(L, scheme)} ${dim(L, `of ${format(r.hex, ctx.format)}${opts.snap ? ', snapped to named colors' : ''}`)}\n\n${strip}${table(entries.map((e, i) => [
      swatch(e.hex, L),
      values[i]!,
      e.named
        ? primaryName(e.named, ctx.lang)
        : '',
      e.named
        ? dim(L, e.named.collection)
        : '',
      e.named
        ? dim(L, `ΔE ${e.deltaE!.toFixed(2)}`)
        : '',
    ]))}\n`)
  }
  await maybeCopy(ctx, values.join(' '))
}
