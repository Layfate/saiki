import type { Collection, NamedColor } from '../types'

/** Compact row emitted by scripts/build-data.ts: [slug, hex, name, romanized, en, tags, L, a, b]. */
export type Row = [string, string, string, string | 0, string | 0, string[], number, number, number]

/** Expand compact generated rows into a `Collection`. */
export function expand(id: string, title: string, rows: Row[]): Collection {
  return {
    id,
    title,
    colors: rows.map(([slug, hex, name, romanized, en, tags, l, a, b]) => {
      const c: NamedColor = {
        id: `${id}/${slug}`,
        collection: id,
        hex,
        name,
        oklab: [l, a, b],
      }
      if (romanized)
        c.romanized = romanized
      if (en)
        c.en = en
      c.tags = tags
      return c
    }),
  }
}
