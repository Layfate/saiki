import type { Collection, NamedColor, ScoredColor } from '../types'
import { isKana, kanaToRomaji, toHiragana } from './kana'

export interface FindOptions {
  collections: Collection[]
  /** Max results. Default 10. `Infinity` for all. */
  limit?: number
}

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

/**
 * Normalize for matching: NFKD, strip diacritics, lowercase, and unify romaji
 * spellings: long vowels, so `kōbai`, `kohbai` and `koubai` all become `kobai`,
 * and `sy`/`cy`/`jy`, so `gunjyo` and `gunjo` are the same.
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
    .replace(/sy(?=[auo])/g, 'sh')
    .replace(/cy(?=[uo])/g, 'ch')
    .replace(/jy(?=[auo])/g, 'j')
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
  /** Native name with kana folded to hiragana, for CJK substring matching. */
  native: string
  /** How the name is read, as normalized romaji. Kana queries match only these. */
  readings: string[]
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
      const readings = color.romanized
        ? [
            makeKey(color.romanized, 1, 20),
          ]
        : []
      if (isKana(color.name)) {
        const key = makeKey(kanaToRomaji(color.name), 1, 20)
        keys.push(key)
        readings.push(key)
      }
      for (const t of color.tags ?? [])
        keys.push(makeKey(t, 0.4, 0))
      return {
        color,
        keys,
        native: toHiragana(color.name),
        readings: readings.map(r => r.compact),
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
  else if (q.length >= 3)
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
 * Score a kana query, as normalized romaji, against a reading. Matches must
 * start on a syllable, so うす finds うすべに (usubeni) but not すすたけ (susutake).
 */
function scoreReading(q: string, reading: string): number {
  const extra = reading.length - q.length
  if (extra === 0 && reading === q)
    return 1020
  if (reading.startsWith(q))
    return 520 - Math.min(100, extra)
  for (let i = reading.indexOf(q); i > 0; i = reading.indexOf(q, i + 1)) {
    if (/[aeioun]/.test(reading[i - 1]!))
      return 320 - Math.min(50, extra)
  }
  return 0
}

/** Compact, normalized form of a query, with kana read as romaji. */
function compactQuery(raw: string, kana: boolean): string {
  return normalize(kana
    ? kanaToRomaji(raw)
    : raw).replace(/[^\p{L}\p{N}]+/gu, '')
}

/**
 * Fuzzy-search named colors across kanji, kana, romaji, English names, ids and tags.
 * Results are sorted by score, then collection order, then name.
 * An empty query returns every color in collection order.
 */
export function find(query: string, options: FindOptions): ScoredColor[] {
  const { collections, limit = 10 } = options
  const raw = query.trim()
  const kana = isKana(raw)
  const native = toHiragana(raw)
  const q = compactQuery(raw, kana)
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
        best = scoreCjk(native, item.native)
        if (kana) {
          for (const r of item.readings)
            best = Math.max(best, scoreReading(q, r))
        }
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

export interface SuggestOptions {
  collections: Collection[]
  /** Max suggestions. Default 5. */
  limit?: number
}

/** How many typos to forgive in a word of this length. */
function allowedTypos(length: number): number {
  return length < 3
    ? 0
    : length < 6
      ? 1
      : length < 10
        ? 2
        : 3
}

/**
 * Edits (insert, delete, replace, swap neighbors) that turn `a` into `b`,
 * or `Infinity` if it takes more than `max`.
 */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max)
    return Infinity
  let before: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      let d = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (same
        ? 0
        : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d = Math.min(d, before[j - 2]! + 1)
      cur.push(d)
    }
    if (Math.min(...cur) > max)
      return Infinity
    before = prev
    prev = cur
  }
  return prev[b.length]! <= max
    ? prev[b.length]!
    : Infinity
}

/** Typos between a query and one name: as a whole, or word by word in any order. */
function typos(q: string, qWords: string[], key: IndexedKey): number {
  const whole = editDistance(q, key.compact, allowedTypos(q.length))
  if (whole <= 1 || key.words.length < 2)
    return whole
  let sum = 0
  for (const w of qWords) {
    let best = Infinity
    for (const kw of key.words)
      best = Math.min(best, editDistance(w, kw, allowedTypos(w.length)))
    sum += best
  }
  // Matching only part of a name is a slightly worse guess than all of it.
  return Math.min(whole, sum + 0.5)
}

/**
 * "Did you mean" guesses for a query that `find()` has no match for: names within
 * a few typos of it, closest first. Kana is compared by reading; kanji gets none.
 */
export function suggest(query: string, options: SuggestOptions): NamedColor[] {
  const { collections, limit = 5 } = options
  const raw = query.trim()
  const kana = isKana(raw)
  if (CJK_RE.test(raw) && !kana)
    return []
  const q = compactQuery(raw, kana)
  if (allowedTypos(q.length) === 0)
    return []
  const qWords = normalize(raw).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

  const found: { color: NamedColor, d: number }[] = []
  for (const c of collections) {
    for (const { color, keys, readings } of indexCollection(c)) {
      const d = kana
        ? Math.min(...readings.map(r => editDistance(q, r, allowedTypos(q.length))))
        // Tags (weight 0.4) describe a color; they aren't its name.
        : Math.min(...keys.filter(k => k.weight === 1).map(k => typos(q, qWords, k)))
      if (d < Infinity)
        found.push({ color, d })
    }
  }
  // The sort is stable, so ties keep collection order.
  return found.sort((a, b) => a.d - b.d).slice(0, limit).map(f => f.color)
}
