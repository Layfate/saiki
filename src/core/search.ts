import type { Collection, NamedColor, ScoredColor } from '../types'

export interface FindOptions {
  collections: Collection[]
  /** Max results. Default 10. `Infinity` for all. */
  limit?: number
}

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

/**
 * Normalize for matching: NFKD, strip diacritics, lowercase, and unify romaji
 * long vowels so `kōbai`, `kohbai` and `koubai` all become `kobai`.
 */
export function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/oh(?![aeiouy])/g, 'o')
    .replace(/ou/g, 'o')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
    .replace(/aa/g, 'a')
}

interface IndexedKey {
  /** Alphanumerics only, normalized. */
  compact: string
  /** Normalized words. */
  words: string[]
  weight: number
  bonus: number
}

interface IndexedColor {
  color: NamedColor
  keys: IndexedKey[]
  /** Raw native name, for CJK substring matching. */
  native: string
  order: number
}

const indexCache = new WeakMap<Collection, IndexedColor[]>()

function makeKey(text: string, weight: number, bonus: number): IndexedKey {
  const n = normalize(text)
  return {
    compact: n.replace(/[^\p{L}\p{N}]+/gu, ''),
    words: n.split(/[^\p{L}\p{N}]+/u).filter(Boolean),
    weight,
    bonus,
  }
}

function indexCollection(c: Collection): IndexedColor[] {
  let idx = indexCache.get(c)
  if (!idx) {
    idx = c.colors.map((color, order) => {
      const keys: IndexedKey[] = [
        makeKey(color.name, 1, 20),
      ]
      if (color.romanized)
        keys.push(makeKey(color.romanized, 1, 20))
      if (color.en)
        keys.push(makeKey(color.en, 1, 10))
      keys.push(makeKey(color.id.slice(color.id.indexOf('/') + 1), 0.9, 0))
      for (const t of color.tags ?? [])
        keys.push(makeKey(t, 0.4, 0))
      return {
        color,
        keys,
        native: color.name,
        order,
      }
    })
    indexCache.set(c, idx)
  }
  return idx
}

/**
 * Subsequence score in [100, 200], or 0 if `q` is not a close-enough subsequence of `k`.
 * Each break in the match costs more than its length, so one missing letter
 * (`sakra` → `sakura`) still matches but scattered letters don't.
 */
function subsequence(q: string, k: string): number {
  let ki = 0
  let breaks = 0
  let gapLen = 0
  let first = -1
  for (const ch of q) {
    const found = k.indexOf(ch, ki)
    if (found < 0)
      return 0
    if (first < 0) {
      first = found
    }
    else if (found > ki) {
      breaks++
      gapLen += found - ki
    }
    ki = found + 1
  }
  const score = 200 - breaks * 40 - gapLen * 5 - first * 5 - (k.length - q.length)
  return score < 100
    ? 0
    : Math.min(200, score)
}

function scoreKey(q: string, qWords: string[], key: IndexedKey): number {
  const k = key.compact
  if (!k)
    return 0
  let s = 0
  if (k === q)
    s = 1000
  else if (k.startsWith(q))
    s = 500 - Math.min(100, k.length - q.length)
  else if (qWords.length > 0 && qWords.every(w => key.words.some(kw => kw.startsWith(w))))
    s = 300 - Math.min(50, k.length - q.length)
  else if (k.includes(q))
    s = 250 - Math.min(50, k.length - q.length)
  else if (q.length >= 2)
    s = subsequence(q, k)
  if (s === 0)
    return 0
  return s * key.weight + key.bonus
}

function scoreCjk(q: string, native: string): number {
  if (native === q)
    return 1020
  if (native.startsWith(q))
    return 520 - (native.length - q.length)
  if (native.includes(q))
    return 320 - (native.length - q.length)
  return 0
}

/**
 * Fuzzy-search named colors across kanji, romaji, English names, ids and tags.
 * Results are sorted by score, then collection order, then name.
 * An empty query returns every color in collection order.
 */
export function find(query: string, options: FindOptions): ScoredColor[] {
  const { collections, limit = 10 } = options
  const raw = query.trim()
  const q = normalize(raw).replace(/[^\p{L}\p{N}]+/gu, '')
  const qWords = normalize(raw).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const cjk = CJK_RE.test(raw)
  const results: { color: NamedColor, score: number, ci: number, order: number }[] = []

  collections.forEach((c, ci) => {
    for (const item of indexCollection(c)) {
      let best = 0
      if (!q) {
        best = 1
      }
      else if (cjk) {
        best = scoreCjk(raw, item.native)
      }
      else {
        for (const key of item.keys) {
          const s = scoreKey(q, qWords, key)
          if (s > best)
            best = s
        }
      }
      if (best > 0) {
        results.push({
          color: item.color,
          score: Math.round(best * 10) / 10,
          ci,
          order: item.order,
        })
      }
    }
  })

  results.sort((a, b) =>
    b.score - a.score
    || a.ci - b.ci
    || (q
      ? (a.color.romanized ?? a.color.name).localeCompare(b.color.romanized ?? b.color.name)
      : a.order - b.order),
  )
  return results.slice(0, limit).map(r => ({ ...r.color, score: r.score }))
}
