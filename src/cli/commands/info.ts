import type { Ctx, Resolved } from '../context'
import { format } from '../../core/format'
import { info } from '../../core/info'
import { nearest } from '../../core/nearest'
import { bold, dim } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson, resolveColor } from '../context'
import { badge, colorJson, displayNames, nearestRow } from '../render'

export function infoData(ctx: Ctx, r: Resolved, k = 5) {
  const i = info(r.hex)
  const near = nearest(r.hex, { collections: ctx.collections, k })
  return {
    input: r.input,
    ...(r.named
      ? {
          named: colorJson(r.named, ctx.format),
        }
      : {}),
    hex: i.hex,
    value: format(i.hex, ctx.format),
    formats: i.formats,
    contrast: { onWhite: i.onWhite, onBlack: i.onBlack },
    tints: i.tints,
    shades: i.shades,
    nearest: near.map(m => ({
      ...colorJson(m.color, ctx.format),
      deltaE: m.deltaE,
    })),
    _info: i,
    _near: near,
  }
}

export function renderInfo(ctx: Ctx, r: Resolved, k = 5): string {
  const d = infoData(ctx, r, k)
  const { _info: i, _near: near } = d
  const L = ctx.level
  const names = r.named && displayNames(r.named, ctx.lang)
  const title = r.named && names
    ? [
        bold(L, names[0]),
        names[1],
        dim(L, r.named.id),
      ].filter(Boolean).join('  ')
    : ''
  const sw = swatch(i.hex, L, 12)
  const lines = [
    `  ${[
      sw,
      bold(L, i.hex),
      title,
    ].filter(Boolean).join('  ')}`,
    `  ${i.formats.rgb}   ${i.formats.hsl}   ${i.formats.hwb}`,
    `  ${i.formats.oklch}   ${i.formats.lab}   ${dim(L, i.formats.cmyk)}`,
    `  on white ${i.onWhite.wcag.toFixed(2)}:1 ${badge(ctx, i.onWhite)} ${dim(L, `Lc ${i.onWhite.apca.toFixed(1)}`)}`
    + ` · on black ${i.onBlack.wcag.toFixed(2)}:1 ${badge(ctx, i.onBlack)} ${dim(L, `Lc ${i.onBlack.apca.toFixed(1)}`)}`,
  ]
  const ramp = (list: string[]) => L
    ? list.map(h => swatch(h, L, 4)).join('')
    : list.join(' ')
  lines.push(`  tints ${ramp(i.tints)}  shades ${ramp(i.shades)}`)
  if (near.length) {
    lines.push('', `  ${dim(L, 'nearest named')}`)
    lines.push(table(near.map(m => nearestRow(ctx, m))))
  }
  return lines.join('\n')
}

export async function runInfo(ctx: Ctx, input: string, command = 'info'): Promise<void> {
  const r = resolveColor(ctx, input)
  if (ctx.json) {
    const { _info, _near, ...data } = infoData(ctx, r)
    printJson(ctx, command, data)
  }
  else {
    ctx.out(`\n${renderInfo(ctx, r)}\n`)
  }
  await maybeCopy(ctx, format(r.hex, ctx.format))
}
