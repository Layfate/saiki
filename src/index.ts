// Public library API. Same functions as `saiki/core`, but searching defaults to
// the bundled collections. Import `saiki/core` + `saiki/data/<id>` to ship only
// the data you need.
import type { PaletteEntry, PaletteOptions, PaletteScheme } from './core/palette'
import type { Collection, NamedColor, NearestMatch, ScoredColor } from './types'
import { nearest as coreNearest } from './core/nearest'
import { palette as corePalette } from './core/palette'
import { find as coreFind, suggest as coreSuggest } from './core/search'
import { builtinCollections } from './data'

export * from './core'
export { builtinCollections }

export interface SearchOptions {
  /** Collections to search. Default: every bundled collection. */
  collections?: Collection[]
}

/** Fuzzy name search. */
export function find(query: string, options: SearchOptions & { limit?: number } = {}): ScoredColor[] {
  return coreFind(query, { ...options, collections: options.collections ?? builtinCollections })
}

/** "Did you mean" guesses for a query `find()` has no match for. */
export function suggest(query: string, options: SearchOptions & { limit?: number } = {}): NamedColor[] {
  return coreSuggest(query, { ...options, collections: options.collections ?? builtinCollections })
}

/** Nearest named colors, ranked by ΔE2000. */
export function nearest(color: string, options: SearchOptions & { k?: number } = {}): NearestMatch[] {
  return coreNearest(color, { ...options, collections: options.collections ?? builtinCollections })
}

/** Color harmonies, optionally snapped to the nearest named colors. */
export function palette(color: string, scheme: PaletteScheme, options: PaletteOptions = {}): PaletteEntry[] {
  return corePalette(color, scheme, { ...options, collections: options.collections ?? builtinCollections })
}
