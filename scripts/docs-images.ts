/**
 * Render the README images in docs/ from real saiki output:
 * ANSI truecolor → SVG "terminal window" screenshots, plus the banner.
 *
 *   pnpm build && pnpm docs:images
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseKeys } from '../src/cli/pick/input'
import { pageSize, render } from '../src/cli/pick/render'
import { initState, update } from '../src/cli/pick/state'
import { labelColor } from '../src/core/contrast'
import { builtinCollections, jp } from '../src/data'
import { width } from '../src/term/ansi'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = (f: string) => join(root, 'docs', f)
mkdirSync(join(root, 'docs'), { recursive: true })

const FG = '#C9D1D9'
const BG = '#0D1117'
const CHROME = '#161B22'
const BORDER = '#30363D'
const FONT = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`
const SIZE = 14
const CELL = 8.45
const LINE = 21
const PAD = 20
const TOP = 44

interface Cell { ch: string, fg: string, bg?: string, bold: boolean, dim: boolean, wide: boolean }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const hex = (r: number, g: number, b: number) => `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`

/** Parse SGR-colored text into a grid of cells. */
function parseAnsi(text: string): Cell[][] {
  // Drop cursor / clear sequences (pick frames use them).
  // eslint-disable-next-line no-control-regex
  const clean = text.replace(/\x1B\[[\d;?]*[HJKhl]/g, '')
  const lines: Cell[][] = []
  let fg = FG
  let bg: string | undefined
  let bold = false
  let dim = false
  let inverse = false
  for (const raw of clean.split(/\r?\n/)) {
    const row: Cell[] = []
    // eslint-disable-next-line no-control-regex
    for (const part of raw.split(/(\x1B\[[\d;]*m)/)) {
      // eslint-disable-next-line no-control-regex
      const m = /^\x1B\[([\d;]*)m$/.exec(part)
      if (m) {
        const codes = (m[1] || '0').split(';').map(Number)
        for (let i = 0; i < codes.length; i++) {
          const c = codes[i]!
          switch (c) {
            case 0:
              fg = FG
              bg = undefined
              bold = dim = inverse = false
              continue
            case 1:
              bold = true
              continue
            case 2:
              dim = true
              continue
            case 22:
              bold = dim = false
              continue
            case 7:
              inverse = true
              continue
            case 27:
              inverse = false
              continue
            case 39:
              fg = FG
              continue
            case 49:
              bg = undefined
              continue
          }
          if ((c === 38 || c === 48) && codes[i + 1] === 2) {
            const color = hex(codes[i + 2]!, codes[i + 3]!, codes[i + 4]!)
            if (c === 38)
              fg = color
            else bg = color
            i += 4
          }
        }
        continue
      }
      for (const ch of part) {
        const wide = width(ch) === 2
        row.push(inverse
          ? {
              ch,
              fg: bg ?? BG,
              bg: fg,
              bold,
              dim,
              wide,
            }
          : { ch, fg, bg, bold, dim, wide })
      }
    }
    lines.push(row)
  }
  while (lines.length && lines.at(-1)!.every(c => c.ch === ' ' && !c.bg))
    lines.pop()
  while (lines.length && lines[0]!.every(c => c.ch === ' ' && !c.bg))
    lines.shift()
  return lines
}

function windowSvg(title: string, lines: Cell[][], minCols = 60): string {
  const cols = Math.max(minCols, ...lines.map(r => r.reduce((n, c) => n + (c.wide ? 2 : 1), 0)))
  const w = Math.ceil(cols * CELL + PAD * 2)
  const h = Math.ceil(TOP + lines.length * LINE + PAD)
  const parts: string[] = []
  lines.forEach((row, y) => {
    const baseY = TOP + y * LINE
    let col = 0
    // Background runs, merged so adjacent cells of one color have no seams.
    let bgRun: { start: number, end: number, color: string } | null = null
    const flushBg = () => {
      if (bgRun)
        parts.push(`<rect x="${(PAD + bgRun.start * CELL).toFixed(1)}" y="${baseY}" width="${((bgRun.end - bgRun.start) * CELL).toFixed(1)}" height="${LINE}" fill="${bgRun.color}"/>`)
      bgRun = null
    }
    for (const c of row) {
      const cw = c.wide ? 2 : 1
      if (c.bg && bgRun?.color === c.bg && bgRun.end === col) {
        bgRun.end += cw
      }
      else {
        flushBg()
        if (c.bg)
          bgRun = { start: col, end: col + cw, color: c.bg }
      }
      col += cw
    }
    flushBg()
    // Text runs with identical style, each glyph placed on the cell grid.
    col = 0
    let run: { xs: string[], text: string, fg: string, bold: boolean, dim: boolean } | null = null
    const flush = () => {
      if (run && run.text.trim()) {
        const attrs = `${run.bold ? ' font-weight="700"' : ''}${run.dim ? ' fill-opacity="0.55"' : ''}`
        parts.push(`<text x="${run.xs.join(' ')}" y="${baseY + 15}" fill="${run.fg}"${attrs}>${esc(run.text)}</text>`)
      }
      run = null
    }
    for (const c of row) {
      const cw = c.wide ? 2 : 1
      if (c.ch !== ' ') {
        if (!run || run.fg !== c.fg || run.bold !== c.bold || run.dim !== c.dim) {
          flush()
          run = {
            xs: [],
            text: '',
            fg: c.fg,
            bold: c.bold,
            dim: c.dim,
          }
        }
        run.xs.push((PAD + col * CELL).toFixed(1))
        run.text += c.ch
      }
      else {
        flush()
      }
      col += cw
    }
    flush()
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10" fill="${BG}" stroke="${BORDER}"/>
<path d="M10.5 0.5h${w - 21}a10 10 0 0 1 10 10v20h-${w - 1}v-20a10 10 0 0 1 10-10z" fill="${CHROME}"/>
<line x1="0.5" y1="30.5" x2="${w - 0.5}" y2="30.5" stroke="${BORDER}"/>
<circle cx="20" cy="15.5" r="5.5" fill="#FF5F57"/><circle cx="38" cy="15.5" r="5.5" fill="#FEBC2E"/><circle cx="56" cy="15.5" r="5.5" fill="#28C840"/>
<text x="${w / 2}" y="20" fill="#8B949E" font-family="${FONT}" font-size="12" text-anchor="middle">${esc(title)}</text>
<g font-family="${FONT}" font-size="${SIZE}" xml:space="preserve">
${parts.join('\n')}
</g>
</svg>
`
}

function runCli(args: string[]): string {
  return execFileSync(process.execPath, [
    join(root, 'bin/saiki.mjs'),
    ...args,
  ], {
    encoding: 'utf8',
    env: {
      ...process.env,
      FORCE_COLOR: '3',
      NO_COLOR: '',
      SAIKI_CONFIG_DIR: join(root, 'test/fixtures/empty-config'),
    },
  })
}

function shot(file: string, commands: string[][], minCols?: number) {
  const prompt = '\x1B[38;2;126;231;135m❯\x1B[0m '
  const text = commands
    .map(args => `${prompt}\x1B[1msaiki ${args.map(a => (/[\s#]/.test(a)
      ? `"${a}"`
      : a)).join(' ')}\x1B[22m\n${runCli(args).replace(/^\n+|\n+$/g, '')}`)
    .join('\n\n')
  writeFileSync(out(file), windowSvg('saiki', parseAnsi(text), minCols))
  console.log(`wrote docs/${file}`)
}

shot('demo.svg', [
  ['sakura'],
  ['#3a7bd5'],
], 78)
shot('palette.svg', [
  [
    'palette',
    'ruri',
    '--scheme',
    'triadic',
    '--collection',
    'jp',
  ],
  ['scale', 'nadeshiko'],
], 70)
shot('contrast.svg', [
  ['contrast', 'white', '#3a7bd5'],
], 70)

// The picker, rendered straight from its frame renderer.
{
  const screen = {
    rows: 22,
    cols: 104,
    level: 3 as const,
    lang: 'en' as const,
  }
  const s = initState(builtinCollections, 'hex')
  for (const k of parseKeys('ao'))
    update(s, k, pageSize(screen))
  update(s, { type: 'down' }, pageSize(screen))
  update(s, { type: 'down' }, pageSize(screen))
  writeFileSync(out('pick.svg'), windowSvg('saiki pick', parseAnsi(render(s, screen)), screen.cols))
  console.log('wrote docs/pick.svg')
}

// Banner: wordmark over a strip of real Japanese traditional colors.
{
  const picks = [
    'sakura',
    'nadeshiko',
    'kohbai',
    'kurenai',
    'benihi',
    'ohni',
    'kanzo',
    'yamabuki',
    'kariyasu',
    'hiwa',
    'moegi',
    'tokiwa',
    'byakuroku',
    'mizu',
    'hanada',
    'ruri',
    'kon',
    'fuji',
    'edomurasaki',
  ].map(s => `jp/${s}`)
  const colors = picks.map(id => jp.colors.find(c => c.id === id)).filter(c => !!c)
  const W = 880
  const H = 200
  const sw = W / colors.length
  const strip = colors.map((c, i) => `<rect x="${(i * sw).toFixed(2)}" y="150" width="${(sw + 0.5).toFixed(2)}" height="50" fill="${c.hex}"><title>${esc(`${c.romanized} ${c.name} ${c.hex}`)}</title></rect>`).join('\n')
  const labels = colors.map((c, i) => `<text x="${(i * sw + sw / 2).toFixed(2)}" y="181" fill="${labelColor(c.hex)}" fill-opacity="0.8" font-size="15" text-anchor="middle">${esc(c.name.slice(0, 2))}</text>`).join('\n')
  writeFileSync(out('banner.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="saiki: every named color, in your terminal">
<title>saiki: every named color, in your terminal</title>
<defs><clipPath id="r"><rect width="${W}" height="${H}" rx="14"/></clipPath></defs>
<g clip-path="url(#r)">
<rect width="${W}" height="${H}" fill="${BG}"/>
<text x="44" y="92" fill="#F0F6FC" font-family="${FONT}" font-size="64" font-weight="700" letter-spacing="-1">saiki</text>
<text x="48" y="126" fill="#8B949E" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="19">Every named color, in your terminal.</text>
<text x="${W - 44}" y="92" fill="#8B949E" font-family="system-ui, sans-serif" font-size="15" text-anchor="end">1,347 colors · 日本の伝統色 · CSS · xkcd</text>
<text x="${W - 44}" y="118" fill="#8B949E" font-family="system-ui, sans-serif" font-size="15" text-anchor="end">ΔE2000 · WCAG + APCA · OKLCH</text>
${strip}
<g font-family="system-ui, 'Hiragino Sans', 'Yu Gothic', 'Noto Sans CJK JP', sans-serif">
${labels}
</g>
</g>
</svg>
`)
  console.log('wrote docs/banner.svg')
}
