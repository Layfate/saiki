import type { NamedColor } from '../../types'
import type { Ctx } from '../context'
import { format } from '../../core/format'
import { table } from '../../term/table'
import { maybeCopy, printJson } from '../context'
import { CliError } from '../errors'
import { colorJson, colorRow } from '../render'

export async function runRandom(ctx: Ctx, opts: { n?: number | string }): Promise<void> {
  const n = opts.n === undefined
    ? 5
    : Number(opts.n)
  if (!Number.isInteger(n) || n <= 0)
    throw new CliError(`-n must be a positive integer (got "${opts.n}")`)
  const pool: NamedColor[] = ctx.collections.flatMap(c => c.colors)
  const picks: NamedColor[] = []
  const used = new Set<number>()
  while (picks.length < Math.min(n, pool.length)) {
    const i = Math.floor(Math.random() * pool.length)
    if (!used.has(i)) {
      used.add(i)
      picks.push(pool[i]!)
    }
  }
  if (ctx.json) {
    printJson(ctx, 'random', {
      results: picks.map(c => colorJson(c, ctx.format)),
    })
  }
  else {
    ctx.out(`\n${table(picks.map(c => colorRow(ctx, c)))}\n`)
  }
  await maybeCopy(ctx, picks[0] && format(picks[0].hex, ctx.format))
}
