import type { Ctx } from '../context'
import { bold, dim } from '../../term/ansi'
import { table } from '../../term/table'
import { printJson } from '../context'
import { colorJson, colorRow } from '../render'

export function runList(ctx: Ctx): void {
  const limit = ctx.limitSet ? ctx.limit : Infinity
  if (ctx.json) {
    printJson(ctx, 'list', {
      collections: ctx.collections.map(c => ({
        id: c.id,
        title: c.title,
        count: c.colors.length,
        colors: c.colors.slice(0, limit).map(x => colorJson(x, ctx.format)),
      })),
    })
    return
  }
  for (const c of ctx.collections) {
    ctx.out(`\n  ${bold(ctx.level, c.title)} ${dim(ctx.level, `${c.id} · ${c.colors.length} colors`)}\n`)
    ctx.out(table(c.colors.slice(0, limit).map(x => colorRow(ctx, x))))
  }
  ctx.out('')
}

export function runCollections(ctx: Ctx): void {
  const builtin = new Set(['jp', 'css', 'xkcd'])
  if (ctx.json) {
    printJson(ctx, 'collections', {
      collections: ctx.available.map(c => ({
        id: c.id,
        title: c.title,
        count: c.colors.length,
        builtin: builtin.has(c.id),
      })),
    })
    return
  }
  ctx.out(`\n${table(ctx.available.map(c => [
    bold(ctx.level, c.id),
    c.title,
    dim(ctx.level, `${c.colors.length}`),
    dim(ctx.level, builtin.has(c.id)
      ? 'built-in'
      : 'custom'),
  ]))}\n`)
}
