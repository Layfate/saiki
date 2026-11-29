import type { Ctx } from '../context'
import { contrast } from '../../core/contrast'
import { format } from '../../core/format'
import { bold, dim, paint } from '../../term/ansi'
import { maybeCopy, printJson, resolveColor } from '../context'
import { badge, check } from '../render'

export async function runContrast(ctx: Ctx, fgInput: string, bgInput: string): Promise<void> {
  const fg = resolveColor(ctx, fgInput)
  const bg = resolveColor(ctx, bgInput)
  const c = contrast(fg.hex, bg.hex)
  if (ctx.json) {
    printJson(ctx, 'contrast', { fg: fg.hex, bg: bg.hex, ...c })
  }
  else {
    const L = ctx.level
    const sample = L
      ? `  ${paint(bg.hex, fg.hex, L, '  The quick brown fox  ')}\n`
      : ''
    ctx.out([
      '',
      `${sample}  ${format(fg.hex, ctx.format)} on ${format(bg.hex, ctx.format)}`,
      `  WCAG ${bold(L, `${c.wcag.toFixed(2)}:1`)}  ${badge(ctx, c)}   `
      + `AA ${check(ctx, c.aa)}  AA large ${check(ctx, c.aaLarge)}  AAA ${check(ctx, c.aaa)}  AAA large ${check(ctx, c.aaaLarge)}`,
      `  APCA ${bold(L, `Lc ${c.apca.toFixed(1)}`)}  ${dim(L, apcaHint(c.apca))}`,
      '',
    ].join('\n'))
  }
  await maybeCopy(ctx, `${c.wcag.toFixed(2)}:1`)
}

/** Rough APCA use-case guidance (Bronze level). */
function apcaHint(lc: number): string {
  const a = Math.abs(lc)
  if (a >= 90)
    return 'body text, any size'
  if (a >= 75)
    return 'body text ≥ 18px'
  if (a >= 60)
    return 'content text ≥ 24px or bold ≥ 16px'
  if (a >= 45)
    return 'headlines, large text'
  if (a >= 30)
    return 'non-text UI, placeholder text'
  if (a >= 15)
    return 'decorative only'
  return 'not readable'
}
