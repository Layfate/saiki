import type { Ctx } from '../context'
import { isColorLiteral } from '../../core/parse'
import { dim } from '../../term/ansi'
import { printJson, resolveColor } from '../context'
import { findData, renderFind, runFind } from './find'
import { infoData, renderInfo, runInfo } from './info'

/** `saiki <query>`: a color literal shows info + nearest names; anything else is a fuzzy find. */
export async function runSmart(ctx: Ctx, query: string): Promise<void> {
  if (isColorLiteral(query))
    return runInfo(ctx, query)
  return runFind(ctx, query)
}

/** Piped stdin: one color or name per line. */
export function runBatch(ctx: Ctx, lines: string[]): void {
  if (ctx.json) {
    printJson(ctx, 'batch', {
      results: lines.map((line) => {
        if (isColorLiteral(line)) {
          const { _info, _near, ...data } = infoData(ctx, resolveColor(ctx, line))
          return { kind: 'color', ...data }
        }
        const { raw: _raw, ...data } = findData(ctx, line)
        return { kind: 'name', ...data }
      }),
    })
    return
  }
  for (const line of lines) {
    ctx.out(`\n  ${dim(ctx.level, `› ${line}`)}`)
    ctx.out(isColorLiteral(line)
      ? renderInfo(ctx, resolveColor(ctx, line), 3)
      : renderFind(ctx, line))
  }
  ctx.out('')
}
