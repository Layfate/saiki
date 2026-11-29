import { slugify } from './normalize'

export type ExportTarget = 'css' | 'scss' | 'tailwind' | 'json'

export const EXPORT_TARGETS: readonly ExportTarget[] = ['css', 'scss', 'tailwind', 'json']

export interface ExportEntry {
  /** Variable name; slugified on output. */
  name: string
  /** Color value in whatever format the caller wants emitted. */
  value: string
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

/**
 * Serialize colors as CSS custom properties, SCSS variables,
 * a Tailwind v4 `@theme` block, or JSON.
 */
export function exportColors(entries: ExportEntry[], to: ExportTarget): string {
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
  }
}
