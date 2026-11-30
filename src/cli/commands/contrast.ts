import type { ContrastTarget } from '../../core/fix'
import type { Ctx } from '../context'
import { contrast } from '../../core/contrast'
import { fixContrast, parseContrastTarget, passingNamed } from '../../core/fix'
import { format } from '../../core/format'
import { bold, dim, paint } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson, resolveColor } from '../context'
import { CliError } from '../errors'
import { badge, check, colorJson, colorRow } from '../render'

export interface ContrastOpts {
  /** `true` for a bare `--fix` (AA), or a target string. */
  fix?: string | boolean | number
  /** Which side `--fix` adjusts: `fg` (default) or `bg`. */
  adjust?: string
}

function targetLabel(t: ContrastTarget, spec: string): string {
  const value = t.metric === 'wcag'
    ? `${t.min}:1`
    : `Lc ${t.min}`
  return /^a/i.test(spec)
    ? `${spec.toUpperCase()} (${value})`
    : value
}

export async function runContrast(ctx: Ctx, fgInput: string, bgInput: string, opts: ContrastOpts = {}): Promise<void> {
  const fg = resolveColor(ctx, fgInput)
  const bg = resolveColor(ctx, bgInput)
  const c = contrast(fg.hex, bg.hex)

  let target: ContrastTarget | undefined
  let label = ''
  if (opts.fix !== undefined && opts.fix !== false) {
    const spec = opts.fix === true
      ? 'aa'
      : String(opts.fix)
    const t = parseContrastTarget(spec)
    if (!t)
      throw new CliError(`--fix must be aa, aa-large, aaa, aaa-large, a ratio like 4.5, or an APCA level like lc60 (got "${spec}")`)
    target = t
    label = targetLabel(t, spec.trim())
  }
  const role = (opts.adjust ?? 'fg') as 'fg' | 'bg'
  if (role !== 'fg' && role !== 'bg')
    throw new CliError(`--adjust must be fg or bg (got "${opts.adjust}")`)

  const [moving, fixed] = role === 'fg'
    ? [fg.hex, bg.hex]
    : [bg.hex, fg.hex]
  const fix = target && fixContrast(moving, fixed, target, role)
  const named = target
    ? passingNamed(moving, fixed, target, { collections: ctx.collections, k: 3, role })
    : []
  const fixedPair = (hex: string) => role === 'fg'
    ? contrast(hex, bg.hex)
    : contrast(fg.hex, hex)

  if (ctx.json) {
    printJson(ctx, 'contrast', {
      fg: fg.hex,
      bg: bg.hex,
      ...c,
      ...(target
        ? {
            fix: {
              target,
              adjust: role,
              result: fix
                ? {
                    hex: fix.hex,
                    value: format(fix.hex, ctx.format),
                    direction: fix.direction,
                    deltaE: fix.deltaE,
                    ...fixedPair(fix.hex),
                  }
                : null,
              named: named.map(m => ({
                ...colorJson(m.color, ctx.format),
                deltaE: m.deltaE,
                ...fixedPair(m.color.hex),
              })),
            },
          }
        : {}),
    })
  }
  else {
    const L = ctx.level
    const sample = L
      ? `  ${paint(bg.hex, fg.hex, L, '  The quick brown fox  ')}\n`
      : ''
    const lines = [
      '',
      `${sample}  ${format(fg.hex, ctx.format)} on ${format(bg.hex, ctx.format)}`,
      `  WCAG ${bold(L, `${c.wcag.toFixed(2)}:1`)}  ${badge(ctx, c)}   `
      + `AA ${check(ctx, c.aa)}  AA large ${check(ctx, c.aaLarge)}  AAA ${check(ctx, c.aaa)}  AAA large ${check(ctx, c.aaaLarge)}`,
      `  APCA ${bold(L, `Lc ${c.apca.toFixed(1)}`)}  ${dim(L, apcaHint(c.apca))}`,
      '',
    ]
    if (target) {
      const what = role === 'fg'
        ? 'text'
        : 'background'
      if (!fix) {
        lines.push(`  ${dim(L, `no ${what} lightness reaches ${label} on this pair`)}`)
      }
      else if (fix.direction === 'none') {
        lines.push(`  ${dim(L, `already meets ${label}`)}`)
      }
      else {
        const r = fixedPair(fix.hex)
        const pair = role === 'fg'
          ? [fix.hex, bg.hex]
          : [fg.hex, fix.hex]
        lines.push(
          `  ${dim(L, `fix for ${label}: ${fix.direction} ${what}, same hue`)}`,
          `  ${[
            swatch(fix.hex, L, 4),
            bold(L, format(fix.hex, ctx.format)),
            `${r.wcag.toFixed(2)}:1`,
            dim(L, `Lc ${r.apca.toFixed(1)}`),
            dim(L, `ΔE ${fix.deltaE.toFixed(2)}`),
          ].filter(Boolean).join('  ')}`,
        )
        if (L)
          lines.push(`  ${paint(pair[1]!, pair[0]!, L, '  The quick brown fox  ')}`)
      }
      if (named.length) {
        lines.push('', `  ${dim(L, 'closest named colors that pass')}`)
        lines.push(table(named.map((m) => {
          const r = fixedPair(m.color.hex)
          return colorRow(ctx, m.color, dim(L, `${r.wcag.toFixed(2)}:1  ΔE ${m.deltaE.toFixed(2)}`))
        })))
      }
      lines.push('')
    }
    ctx.out(lines.join('\n'))
  }
  await maybeCopy(ctx, fix && fix.direction !== 'none'
    ? format(fix.hex, ctx.format)
    : `${c.wcag.toFixed(2)}:1`)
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
