import type { Ctx } from '../context'
import process from 'node:process'
import { format } from '../../core/format'
import { find } from '../../core/search'
import { table } from '../../term/table'
import { maybeCopy, printJson } from '../context'
import { CliError } from '../errors'
import { colorJson, colorRow } from '../render'

export function findData(ctx: Ctx, query: string) {
  const results = find(query, { collections: ctx.collections, limit: ctx.limit })
  return {
    query,
    results: results.map(r => ({
      ...colorJson(r, ctx.format),
      score: r.score,
    })),
    raw: results,
  }
}

export function renderFind(ctx: Ctx, query: string): string {
  const { raw } = findData(ctx, query)
  if (!raw.length)
    return `  no colors match "${query}"`
  return table(raw.map(c => colorRow(ctx, c)))
}

export async function runFind(ctx: Ctx, query: string): Promise<void> {
  if (!query.trim())
    throw new CliError('Usage: saiki find <name>')
  const data = findData(ctx, query)
  if (ctx.json)
    printJson(ctx, 'find', { query, results: data.results })
  else ctx.out(`\n${renderFind(ctx, query)}\n`)
  await maybeCopy(ctx, data.raw[0] && format(data.raw[0].hex, ctx.format))
  if (!data.raw.length)
    process.exitCode = 1
}
