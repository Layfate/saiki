import type { Ctx } from '../context'
import { format } from '../../core/format'
import { nearest } from '../../core/nearest'
import { bold } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson, resolveColor } from '../context'
import { colorJson, nearestRow } from '../render'

export async function runNear(ctx: Ctx, input: string): Promise<void> {
  const r = resolveColor(ctx, input)
  const near = nearest(r.hex, {
    collections: ctx.collections,
    k: ctx.limitSet
      ? ctx.limit
      : Math.min(ctx.limit, 10),
  })
  if (ctx.json) {
    printJson(ctx, 'near', {
      input: r.input,
      hex: r.hex,
      results: near.map(m => ({
        ...colorJson(m.color, ctx.format),
        deltaE: m.deltaE,
      })),
    })
  }
  else {
    ctx.out(`\n  ${[
      swatch(r.hex, ctx.level, 12),
      bold(ctx.level, format(r.hex, ctx.format)),
    ].filter(Boolean).join('  ')}\n`)
    ctx.out(`${table(near.map(m => nearestRow(ctx, m)))}\n`)
  }
  await maybeCopy(ctx, near[0] && format(near[0].color.hex, ctx.format))
}
