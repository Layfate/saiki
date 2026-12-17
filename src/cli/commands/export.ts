import type { ExportEntry, ExportTarget } from '../../core/export'
import type { Ctx } from '../context'
import process from 'node:process'
import { EXPORT_TARGETS, exportColors } from '../../core/export'
import { format } from '../../core/format'
import { nearest } from '../../core/nearest'
import { isColorLiteral } from '../../core/parse'
import { scale, SCALE_STEPS } from '../../core/scale'
import { find } from '../../core/search'
import { didYouMean, maybeCopy, printJson, resolveColor } from '../context'
import { CliError } from '../errors'
import { primaryName } from '../render'

export async function runExport(ctx: Ctx, query: string, opts: { to?: string, scale?: boolean, name?: string }): Promise<void> {
  const to = (opts.to ?? 'css') as ExportTarget
  if (!EXPORT_TARGETS.includes(to))
    throw new CliError(`--to must be one of ${EXPORT_TARGETS.join(', ')} (got "${opts.to}")`)
  if (!query.trim())
    throw new CliError(`Usage: saiki export <name|color> --to ${EXPORT_TARGETS.join('|')}`)

  let entries: ExportEntry[]
  if (isColorLiteral(query) || opts.scale) {
    // A color (or --scale): export its 50–950 scale, named after the color.
    const r = resolveColor(ctx, query)
    const base = opts.name
      ?? (r.named
        ? primaryName(r.named)
        : undefined)
      ?? (([m]) => m
        ? primaryName(m.color)
        : 'color')(nearest(r.hex, { collections: ctx.collections, k: 1 }))
    const s = scale(r.hex)
    entries = SCALE_STEPS.map(k => ({
      name: `${base}-${k}`,
      value: format(s[k], ctx.format),
      hex: s[k],
    }))
  }
  else {
    const results = find(query, { collections: ctx.collections, limit: ctx.limit })
    if (!results.length)
      throw new CliError(`No colors match "${query}"${didYouMean(ctx, query)}`)
    entries = results.map(c => ({
      name: primaryName(c),
      value: format(c.hex, ctx.format),
      hex: c.hex,
    }))
  }

  const text = exportColors(entries, to, { title: query })
  if (ctx.json && to !== 'json')
    printJson(ctx, 'export', { to, text })
  else process.stdout.write(text)
  await maybeCopy(ctx, text)
}
