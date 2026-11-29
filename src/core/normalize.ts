import type { Collection, HueFamily, NamedColor, Vec3 } from '../types'
import { hexToOklab } from './color-space'
import { parse } from './parse'

/** Raw entry shape accepted from source data and user JSON collections. */
export interface RawColor {
  name: string
  hex: string
  romanized?: string
  en?: string
  tags?: string[]
  /** Optional explicit slug; derived from romanized/en/name otherwise. */
  slug?: string
}

export interface NormalizeResult {
  collection: Collection
  errors: string[]
}

/** Classify a color into a coarse hue family from its OKLab coordinates. */
export function hueFamily([l, a, b]: Vec3): HueFamily {
  const c = Math.hypot(a, b)
  if (c < 0.022 || (l < 0.25 && c < 0.03))
    return 'gray'
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  if (h >= 345 || h < 25) {
    return l > 0.75
      ? 'pink'
      : 'red'
  }
  if (h < 70) {
    return l < 0.62
      ? 'brown'
      : 'orange'
  }
  if (h < 115) {
    return l < 0.55
      ? 'brown'
      : 'yellow'
  }
  if (h < 170)
    return 'green'
  if (h < 225)
    return 'cyan'
  if (h < 295)
    return 'blue'
  if (h < 330)
    return 'purple'
  return l > 0.6
    ? 'pink'
    : 'purple'
}

/** ASCII kebab-case slug. Returns '' if nothing ASCII survives. */
export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, p: string, ch: string) => p + ch.toUpperCase())
}

/** Romanized readings arrive in many casings; display them in Title Case without disambiguating digits. */
export function cleanRomanized(s: string): string {
  return titleCase(s.trim().replace(/\d+$/, ''))
}

function round(n: number): number {
  return Math.round(n * 1e5) / 1e5
}

/**
 * Validate and normalize raw entries into a `Collection`.
 * Never throws: problems are reported in `errors` and the offending entries skipped.
 */
export function normalizeCollection(
  id: string,
  title: string,
  raw: unknown,
  source = id,
): NormalizeResult {
  const errors: string[] = []
  const colors: NamedColor[] = []
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id))
    errors.push(`${source}: collection id "${id}" must be lowercase letters, digits and dashes`)
  if (!Array.isArray(raw)) {
    errors.push(`${source}: expected an array of colors`)
    return {
      collection: { id, title, colors },
      errors,
    }
  }

  const seen = new Map<string, number>()
  raw.forEach((entry: unknown, i) => {
    const where = `${source}: colors[${i}]`
    if (!entry || typeof entry !== 'object') {
      errors.push(`${where} must be an object like { "name": "Ocean", "hex": "#0077BE" }`)
      return
    }
    const e = entry as Record<string, unknown>
    const name = typeof e.name === 'string'
      ? e.name.trim()
      : ''
    if (!name) {
      errors.push(`${where} is missing a "name"`)
      return
    }
    const rawHex = typeof e.hex === 'string'
      ? e.hex
      : typeof e.value === 'string'
        ? e.value
        : ''
    const hex = /^#[\da-f]{6}$/i.test(rawHex.trim())
      ? rawHex.trim().toUpperCase()
      : (rawHex
          ? parse(rawHex)
          : null)
    if (!hex) {
      errors.push(`${where} ("${name}"): ${rawHex
        ? `"${rawHex}" is not a valid color`
        : 'is missing a "hex" value'}`)
      return
    }
    for (const key of ['romanized', 'en', 'slug'] as const) {
      if (e[key] !== undefined && typeof e[key] !== 'string')
        errors.push(`${where} ("${name}"): "${key}" must be a string`)
    }
    if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(t => typeof t === 'string')))
      errors.push(`${where} ("${name}"): "tags" must be an array of strings`)

    const romanized = typeof e.romanized === 'string' && e.romanized.trim()
      ? cleanRomanized(e.romanized)
      : undefined
    const en = typeof e.en === 'string' && e.en.trim()
      ? e.en.trim()
      : undefined
    const base = slugify(typeof e.slug === 'string'
      ? e.slug
      : (romanized ?? en ?? name)) || `color-${i + 1}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    const slug = n === 1
      ? base
      : `${base}-${n}`

    const oklab = hexToOklab(hex).map(round) as Vec3
    const manual = Array.isArray(e.tags)
      ? e.tags.filter((t): t is string => typeof t === 'string').map(t => t.toLowerCase())
      : []
    const tags = [
      ...new Set([
        hueFamily(oklab),
        ...manual,
      ]),
    ]

    const color: NamedColor = {
      id: `${id}/${slug}`,
      collection: id,
      hex,
      name,
      oklab,
    }
    if (romanized)
      color.romanized = romanized
    if (en)
      color.en = en
    color.tags = tags
    colors.push(color)
  })

  return {
    collection: { id, title, colors },
    errors,
  }
}
