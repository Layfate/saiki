import type { ColorLevel } from '../../term/detect'
import type { PickState } from './state'
import { contrast } from '../../core/contrast'
import { format, formatAll } from '../../core/format'
import { bold, dim, padEnd, truncate, width } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { displayNames } from '../render'
import { activeCollections } from './state'

export interface Screen {
  rows: number
  cols: number
  level: ColorLevel
  lang: 'en' | 'native'
}

const PANEL_W = 40
const HEADER = 2
const FOOTER = 2

export function pageSize(screen: Screen): number {
  return Math.max(1, screen.rows - HEADER - FOOTER)
}

function panel(s: PickState, screen: Screen, h: number): string[] {
  const c = s.results[s.sel]
  const L = screen.level
  const w = PANEL_W - 2
  const lines: string[] = []
  if (!c)
    return lines
  const block = Math.min(6, Math.max(2, h - 14))
  for (let i = 0; i < block; i++) {
    lines.push(swatch(c.hex, L, w) || (i === 0
      ? `[${c.hex}]`
      : ''))
  }
  const [a, b] = displayNames(c, screen.lang)
  lines.push('', bold(L, truncate(a, w)))
  if (b)
    lines.push(truncate(b, w))
  lines.push(dim(L, truncate(c.id, w)), '')
  const f = formatAll(c.hex)
  for (const k of ['hex', 'rgb', 'hsl', 'oklch', 'lab'] as const) {
    const v = truncate(f[k], w)
    lines.push(k === s.format
      ? bold(L, `› ${v}`)
      : `  ${v}`)
  }
  const ow = contrast(c.hex, '#FFFFFF')
  const ob = contrast(c.hex, '#000000')
  lines.push('', dim(L, `white ${ow.wcag.toFixed(2)}:1  black ${ob.wcag.toFixed(2)}:1`))
  if (c.tags?.length)
    lines.push(dim(L, truncate(c.tags.join(' · '), w)))
  return lines.slice(0, h)
}

/** Full frame. Every line is cleared to the end, so no stale text survives a repaint. */
export function render(s: PickState, screen: Screen): string {
  const L = screen.level
  const { rows, cols } = screen
  const showPanel = cols >= 90
  const listW = showPanel
    ? cols - PANEL_W - 1
    : cols
  const page = pageSize(screen)

  const scope = s.collection < 0
    ? 'all'
    : activeCollections(s)[0]!.id
  const count = s.guessed
    ? 'no match, did you mean'
    : s.results.length
  const status = dim(L, `${count} · ${scope} · ${s.format}`)
  const prompt = `${bold(L, ' saiki ›')} ${s.query}${L ? '\x1B[7m \x1B[27m' : '_'}`
  const head = width(prompt) + width(status) + 2 <= cols
    ? prompt + ' '.repeat(cols - width(prompt) - width(status) - 1) + status
    : prompt
  const out: string[] = [
    head,
    dim(L, '─'.repeat(Math.max(0, cols - 1))),
  ]

  const side = showPanel
    ? panel(s, screen, page)
    : []
  for (let i = 0; i < page; i++) {
    const idx = s.scroll + i
    const c = s.results[idx]
    let line = ''
    if (c) {
      const selected = idx === s.sel
      const [a, b] = displayNames(c, screen.lang)
      const value = format(c.hex, s.format)
      const marker = selected
        ? bold(L, '›')
        : ' '
      const sw = swatch(c.hex, L, 4)
      const fixed = 2 + (sw ? 5 : 0) + width(value) + 2
      const nameW = Math.max(4, listW - fixed - 8)
      const names = truncate(b
        ? `${a}  ${b}`
        : a, nameW)
      const body = `${marker} ${sw
        ? `${sw} `
        : ''}${value}  ${selected
        ? bold(L, names)
        : names}`
      line = padEnd(body, listW - 6) + dim(L, c.collection.padStart(5).slice(-5))
    }
    else if (i === 0 && !s.results.length) {
      line = dim(L, '  no matches')
    }
    if (showPanel)
      line = `${padEnd(line, listW)} ${side[i] ?? ''}`
    out.push(line)
  }

  out.push(dim(L, '─'.repeat(Math.max(0, cols - 1))))
  out.push(dim(L, truncate(' ↑↓ move · type to filter · Tab format · Shift+Tab collection · Enter copy · Esc quit', cols - 1)))
  return `\x1B[H${out.slice(0, rows).map(l => `${l}\x1B[K`).join('\r\n')}\x1B[J`
}
