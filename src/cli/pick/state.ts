import type { Collection, ColorFormat, NamedColor } from '../../types'
import type { Key } from './input'
import { find, suggest } from '../../core/search'
import { COLOR_FORMATS } from '../../types'

export interface PickState {
  query: string
  /** Index of the selected row in `results`. */
  sel: number
  /** First visible row. */
  scroll: number
  format: ColorFormat
  /** -1 = all selected collections; otherwise an index into `collections`. */
  collection: number
  collections: Collection[]
  results: NamedColor[]
  /** True when nothing matches and `results` are "did you mean" guesses. */
  guessed: boolean
  done: boolean
  chosen: NamedColor | null
}

export function initState(collections: Collection[], format: ColorFormat): PickState {
  const s: PickState = {
    query: '',
    sel: 0,
    scroll: 0,
    format,
    collection: -1,
    collections,
    results: [],
    guessed: false,
    done: false,
    chosen: null,
  }
  refilter(s)
  return s
}

export function activeCollections(s: PickState): Collection[] {
  return s.collection < 0
    ? s.collections
    : [s.collections[s.collection]!]
}

export function refilter(s: PickState): void {
  s.results = find(s.query, {
    collections: activeCollections(s),
    limit: Infinity,
  })
  s.guessed = false
  if (!s.results.length) {
    s.results = suggest(s.query, {
      collections: activeCollections(s),
    })
    s.guessed = s.results.length > 0
  }
  s.sel = 0
  s.scroll = 0
}

/** Apply one key. `pageSize` is the number of visible list rows. */
export function update(s: PickState, key: Key, pageSize: number): void {
  const n = s.results.length
  const move = (d: number) => {
    s.sel = n
      ? Math.max(0, Math.min(n - 1, s.sel + d))
      : 0
  }
  switch (key.type) {
    case 'char':
      s.query += key.ch
      refilter(s)
      break
    case 'backspace':
      if (s.query) {
        s.query = [...s.query].slice(0, -1).join('')
        refilter(s)
      }
      break
    case 'ctrl-u':
      s.query = ''
      refilter(s)
      break
    case 'ctrl-w':
      s.query = s.query.replace(/\S*\s*$/, '')
      refilter(s)
      break
    case 'up':
    case 'ctrl-p':
      move(-1)
      break
    case 'down':
    case 'ctrl-n':
      move(1)
      break
    case 'pageup':
      move(-pageSize)
      break
    case 'pagedown':
      move(pageSize)
      break
    case 'home':
      s.sel = 0
      break
    case 'end':
      s.sel = Math.max(0, n - 1)
      break
    case 'tab':
      s.format = COLOR_FORMATS[(COLOR_FORMATS.indexOf(s.format) + 1) % COLOR_FORMATS.length]!
      break
    case 'backtab': {
      // Cycle: all → each collection → all.
      const next = s.collection + 1
      s.collection = next >= s.collections.length
        ? -1
        : next
      if (s.collections.length <= 1)
        s.collection = -1
      refilter(s)
      break
    }
    case 'enter':
      s.chosen = s.results[s.sel] ?? null
      s.done = true
      break
    case 'escape':
    case 'ctrl-c':
      s.done = true
      break
  }
  // Keep the selection visible.
  if (s.sel < s.scroll)
    s.scroll = s.sel
  else if (s.sel >= s.scroll + pageSize)
    s.scroll = s.sel - pageSize + 1
}
