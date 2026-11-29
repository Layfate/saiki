import { padEnd, width } from './ansi'

/** Align rows of cells into columns separated by `gap` spaces. Trailing empty cells are trimmed. */
export function table(rows: string[][], { indent = 2, gap = 2 }: { indent?: number, gap?: number } = {}): string {
  const cols = Math.max(0, ...rows.map(r => r.length))
  const widths = Array.from({ length: cols }, (_, i) => Math.max(0, ...rows.map(r => width(r[i] ?? ''))))
  return rows
    .map((r) => {
      let last = r.length - 1
      while (last >= 0 && !r[last])
        last--
      const cells = r.slice(0, last + 1).map((c, i) => (i === last
        ? c
        : padEnd(c, widths[i]!)))
      return ' '.repeat(indent) + cells.filter((c, i) => c || widths[i]).join(' '.repeat(gap))
    })
    .join('\n')
}
