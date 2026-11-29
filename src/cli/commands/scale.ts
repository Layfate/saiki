import type { Ctx } from '../context'
import { format } from '../../core/format'
import { scale, SCALE_STEPS, scaleAnchor } from '../../core/scale'
import { dim } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson, resolveColor } from '../context'

export async function runScale(ctx: Ctx, input: string): Promise<void> {
  const r = resolveColor(ctx, input)
  const s = scale(r.hex)
  const anchor = scaleAnchor(r.hex)
  if (ctx.json) {
    printJson(ctx, 'scale', {
      input: r.input,
      hex: r.hex,
      anchor,
      steps: Object.fromEntries(SCALE_STEPS.map(k => [
        k,
        format(s[k], ctx.format),
      ])),
    })
  }
  else {
    ctx.out(`\n${table(SCALE_STEPS.map(k => [
      String(k).padStart(3),
      swatch(s[k], ctx.level, 10),
      format(s[k], ctx.format),
      k === anchor
        ? dim(ctx.level, '← input')
        : '',
    ]))}\n`)
  }
  await maybeCopy(ctx, SCALE_STEPS.map(k => format(s[k], ctx.format)).join(' '))
}
