import type { MixSpace } from '../../core/mix'
import type { Ctx } from '../context'
import { format } from '../../core/format'
import { gradient, mix, MIX_SPACES } from '../../core/mix'
import { nearest } from '../../core/nearest'
import { bold, dim } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson, resolveColor } from '../context'
import { CliError } from '../errors'
import { colorJson, primaryName } from '../render'

export interface MixOpts {
  steps?: number | string
  ratio?: number | string
  space?: string
}

export async function runMix(ctx: Ctx, aInput: string, bInput: string, opts: MixOpts = {}): Promise<void> {
  const space = (opts.space ?? 'oklab') as MixSpace
  if (!MIX_SPACES.includes(space))
    throw new CliError(`--space must be one of ${MIX_SPACES.join(', ')} (got "${opts.space}")`)
  if (opts.steps !== undefined && opts.ratio !== undefined)
    throw new CliError('use either --steps or --ratio, not both')
  const a = resolveColor(ctx, aInput)
  const b = resolveColor(ctx, bInput)

  let colors: string[]
  let ratio: number | undefined
  if (opts.steps !== undefined) {
    const steps = Number(opts.steps)
    if (!Number.isInteger(steps) || steps < 2 || steps > 100)
      throw new CliError(`--steps must be an integer from 2 to 100 (got "${opts.steps}")`)
    colors = gradient(a.hex, b.hex, steps, space)
  }
  else {
    const raw = String(opts.ratio ?? '0.5').trim()
    ratio = raw.endsWith('%')
      ? Number(raw.slice(0, -1)) / 100
      : Number(raw)
    if (!(ratio >= 0 && ratio <= 1))
      throw new CliError(`--ratio must be between 0 and 1, or a percentage like 25% (got "${opts.ratio}")`)
    colors = [
      mix(a.hex, b.hex, ratio, space),
    ]
  }

  const entries = colors.map((hex) => {
    const [m] = nearest(hex, { collections: ctx.collections, k: 1 })
    return {
      hex,
      value: format(hex, ctx.format),
      near: m,
    }
  })

  if (ctx.json) {
    printJson(ctx, 'mix', {
      a: a.hex,
      b: b.hex,
      space,
      ...(ratio === undefined
        ? { steps: colors.length }
        : { ratio }),
      colors: entries.map(e => ({
        hex: e.hex,
        value: e.value,
        nearest: e.near
          ? {
              ...colorJson(e.near.color, ctx.format),
              deltaE: e.near.deltaE,
            }
          : null,
      })),
    })
  }
  else {
    const L = ctx.level
    const strip = L && entries.length > 1
      ? `  ${entries.map(e => swatch(e.hex, L, Math.max(2, Math.floor(48 / entries.length)))).join('')}\n\n`
      : ''
    const what = ratio === undefined
      ? `${colors.length} steps`
      : `${Math.round(ratio * 100)}%`
    ctx.out(`\n  ${bold(L, 'mix')} ${dim(L, `${format(a.hex, ctx.format)} → ${format(b.hex, ctx.format)}, ${what} in ${space}`)}\n\n${strip}${table(entries.map(e => [
      swatch(e.hex, L),
      e.value,
      e.near
        ? primaryName(e.near.color, ctx.lang)
        : '',
      e.near
        ? dim(L, e.near.color.collection)
        : '',
      e.near
        ? dim(L, `ΔE ${e.near.deltaE.toFixed(2)}`)
        : '',
    ]))}\n`)
  }
  await maybeCopy(ctx, entries.map(e => e.value).join(' '))
}
