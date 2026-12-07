import { slugify } from './normalize'
import { parse } from './parse'

export type ExportTarget = 'css' | 'scss' | 'tailwind' | 'json' | 'tokens' | 'gpl'

export const EXPORT_TARGETS: readonly ExportTarget[] = [
  'css',
  'scss',
  'tailwind',
  'json',
  'tokens',
  'gpl',
]

export interface ExportEntry {
  /** Variable name; slugified on output (kept as written in a `.gpl` palette). */
  name: string
  /** Color value in whatever format the caller wants emitted. */
  value: string
  /**
   * The color as `#RRGGBB`. `tokens` and `gpl` need sRGB channels, so they use
   * this, falling back to parsing `value`.
   */
  hex?: string
}

export interface ExportOptions {
  /** Palette name for `gpl` (default `saiki`). */
  title?: string
}

/** Make names unique and CSS-identifier safe. */
function names(entries: ExportEntry[]): string[] {
  const seen = new Map<string, number>()
  return entries.map((e) => {
    let base = slugify(e.name) || 'color'
    if (/^\d/.test(base))
      base = `c-${base}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1
      ? base
      : `${base}-${n}`
  })
}

function rgb(e: ExportEntry): [number, number, number] {
  const hex = e.hex ?? parse(e.value, { cssNames: true })
  if (!hex)
    throw new TypeError(`saiki: "${e.value}" is not a valid color`)
  const n = Number.parseInt(hex.slice(1), 16)
  return [n >> 16 & 255, n >> 8 & 255, n & 255]
}

const hex2 = (v: number) => v.toString(16).padStart(2, '0')

/** One-line, tab-free text, as the GIMP palette format needs. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * Serialize colors as CSS custom properties, SCSS variables, a Tailwind v4
 * `@theme` block, JSON, W3C design tokens (DTCG 2025.10, under a `color`
 * group), or a GIMP palette (`.gpl`, also read by Inkscape, Krita and Aseprite).
 */
export function exportColors(entries: ExportEntry[], to: ExportTarget, options: ExportOptions = {}): string {
  const ids = names(entries)
  const rows = entries.map((e, i) => [ids[i]!, e.value] as const)
  switch (to) {
    case 'css':
      return `:root {\n${rows.map(([n, v]) => `  --${n}: ${v};`).join('\n')}\n}\n`
    case 'scss':
      return `${rows.map(([n, v]) => `$${n}: ${v};`).join('\n')}\n`
    case 'tailwind':
      return `@theme {\n${rows.map(([n, v]) => `  --color-${n}: ${v};`).join('\n')}\n}\n`
    case 'json':
      return `${JSON.stringify(Object.fromEntries(rows), null, 2)}\n`
    case 'tokens': {
      const color = Object.fromEntries(entries.map((e, i) => {
        const c = rgb(e)
        return [
          ids[i]!,
          {
            $type: 'color',
            $value: {
              colorSpace: 'srgb',
              components: c.map(v => Math.round(v / 255 * 1e4) / 1e4),
              hex: `#${c.map(hex2).join('')}`,
            },
            ...(oneLine(e.name).toLowerCase() !== ids[i]
              ? {
                  $description: oneLine(e.name),
                }
              : {}),
          },
        ]
      }))
      return `${JSON.stringify({ color }, null, 2)}\n`
    }
    case 'gpl': {
      const lines = entries.map((e) => {
        const c = rgb(e)
        return `${c.map(v => String(v).padStart(3)).join(' ')}\t${oneLine(e.name) || 'color'}`
      })
      return `GIMP Palette\nName: ${oneLine(options.title ?? '') || 'saiki'}\nColumns: 0\n#\n${lines.join('\n')}\n`
    }
  }
}
