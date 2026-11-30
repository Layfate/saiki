import type { CvdType } from '../../core/cvd'
import type { Ctx, Resolved } from '../context'
import process from 'node:process'
import { CVD_CONFUSION_THRESHOLD, CVD_TYPES, cvdConflicts, simulateCvd } from '../../core/cvd'
import { format } from '../../core/format'
import { bold, dim, fg } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { printJson, resolveColor } from '../context'
import { CliError } from '../errors'
import { colorJson, primaryName } from '../render'

const SHORT: Record<CvdType, string> = {
  protanopia: 'protan',
  deuteranopia: 'deutan',
  tritanopia: 'tritan',
  achromatopsia: 'achroma',
}

function label(ctx: Ctx, r: Resolved): string {
  return r.named
    ? primaryName(r.named, ctx.lang)
    : format(r.hex, ctx.format)
}

export async function runCvd(ctx: Ctx, inputs: string[]): Promise<void> {
  // Accept `saiki cvd ruri sakura` and `saiki cvd ruri,sakura`.
  const items = inputs.flatMap(s => s.split(',')).map(s => s.trim()).filter(Boolean)
  if (!items.length)
    throw new CliError('give one or more colors, e.g. saiki cvd ruri sakura "#3a7bd5"')
  const resolved = items.map(s => resolveColor(ctx, s))
  const hexes = resolved.map(r => r.hex)
  const sims = resolved.map(r => Object.fromEntries(CVD_TYPES.map(t => [
    t,
    simulateCvd(r.hex, t),
  ])) as Record<CvdType, string>)
  const conflicts = cvdConflicts(hexes)
  // Like `find` with no matches: scripts can gate a palette on `saiki cvd`.
  if (conflicts.length)
    process.exitCode = 1

  if (ctx.json) {
    printJson(ctx, 'cvd', {
      threshold: CVD_CONFUSION_THRESHOLD,
      colors: resolved.map((r, i) => ({
        input: r.input,
        hex: r.hex,
        value: format(r.hex, ctx.format),
        ...(r.named
          ? {
              named: colorJson(r.named, ctx.format),
            }
          : {}),
        simulated: Object.fromEntries(CVD_TYPES.map(t => [
          t,
          format(sims[i]![t], ctx.format),
        ])),
      })),
      conflicts,
    })
    return
  }

  const L = ctx.level
  const cell = (hex: string) => [
    swatch(hex, L, 4),
    format(hex, ctx.format),
  ].filter(Boolean).join(' ')
  const head = [
    '',
    dim(L, 'normal'),
    ...CVD_TYPES.map(t => dim(L, SHORT[t])),
  ]
  const rows = resolved.map((r, i) => [
    bold(L, label(ctx, r)),
    cell(r.hex),
    ...CVD_TYPES.map(t => cell(sims[i]![t])),
  ])
  const lines = [
    '',
    table([head, ...rows]),
    '',
  ]
  if (resolved.length > 1) {
    if (conflicts.length) {
      lines.push(`  ${fg('#EAB308', L, 'hard to tell apart')} ${dim(L, `(ΔE2000 < ${CVD_CONFUSION_THRESHOLD})`)}`)
      lines.push(table(conflicts.map(c => [
        `${label(ctx, resolved[c.a]!)} × ${label(ctx, resolved[c.b]!)}`,
        SHORT[c.type],
        `ΔE ${c.deltaE.toFixed(2)}`,
        dim(L, `normal ΔE ${c.normalDeltaE.toFixed(2)}`),
      ])))
    }
    else {
      lines.push(`  ${fg('#22C55E', L, '✓')} every pair stays distinguishable ${dim(L, `(ΔE2000 ≥ ${CVD_CONFUSION_THRESHOLD} for protan, deutan and tritan)`)}`)
    }
    lines.push('')
  }
  ctx.out(lines.join('\n'))
  if (conflicts.length)
    process.exitCode = 1
}
