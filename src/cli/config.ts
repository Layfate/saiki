import type { Collection, ColorFormat } from '../types'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { normalizeCollection } from '../core/normalize'
import { COLOR_FORMATS } from '../types'
import { CliError } from './errors'

export interface Config {
  collections?: string[]
  format?: ColorFormat
  limit?: number
  lang?: 'en' | 'native'
}

export function configDir(env: Record<string, string | undefined>): string {
  if (env.SAIKI_CONFIG_DIR)
    return env.SAIKI_CONFIG_DIR
  const base = env.XDG_CONFIG_HOME || join(homedir(), '.config')
  return join(base, 'saiki')
}

function readJson(path: string, label = path): unknown {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  }
  catch (e) {
    throw new CliError(`Could not read ${label}: ${(e as Error).message}`)
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  }
  catch (e) {
    throw new CliError(`${label} is not valid JSON: ${(e as Error).message}`)
  }
}

/** Load and validate `<configDir>/config.json`. Missing file → `{}`. */
export function loadConfig(dir: string): Config {
  const path = join(dir, 'config.json')
  if (!existsSync(path))
    return {}
  const raw = readJson(path)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new CliError(`${path}: expected an object like { "collections": ["jp", "css"], "format": "hex", "limit": 10 }`)
  const c = raw as Record<string, unknown>
  const errors: string[] = []
  const out: Config = {}
  if (c.collections !== undefined) {
    if (Array.isArray(c.collections) && c.collections.every(x => typeof x === 'string'))
      out.collections = c.collections as string[]
    else errors.push('"collections" must be an array of collection ids, e.g. ["jp", "css"]')
  }
  if (c.format !== undefined) {
    if (COLOR_FORMATS.includes(c.format as ColorFormat))
      out.format = c.format as ColorFormat
    else errors.push(`"format" must be one of ${COLOR_FORMATS.join(', ')}`)
  }
  if (c.limit !== undefined) {
    if (typeof c.limit === 'number' && Number.isInteger(c.limit) && c.limit > 0)
      out.limit = c.limit
    else errors.push('"limit" must be a positive integer')
  }
  if (c.lang !== undefined) {
    if (c.lang === 'en' || c.lang === 'native')
      out.lang = c.lang
    else errors.push('"lang" must be "en" or "native"')
  }
  for (const k of Object.keys(c)) {
    if (![
      'collections',
      'format',
      'limit',
      'lang',
      '$schema',
    ].includes(k)) {
      errors.push(`unknown key "${k}"`)
    }
  }
  if (errors.length)
    throw new CliError(`${path}:\n${errors.map(e => `  • ${e}`).join('\n')}`)
  return out
}

/**
 * Load a user collection file. Accepts either an array of colors or
 * `{ "id": "brand", "title": "Brand colors", "colors": [...] }`.
 */
export function loadCollectionFile(path: string, label = path): Collection {
  const raw = readJson(path, label)
  const fileId = basename(path).replace(/\.json$/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-')
  let id = fileId
  let title = fileId
  let colors: unknown = raw
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>
    if (typeof o.id === 'string')
      id = o.id
    if (typeof o.title === 'string')
      title = o.title
    colors = o.colors
    if (colors === undefined)
      throw new CliError(`${label}: missing "colors" array. Expected { "id": "${id}", "colors": [{ "name": "Ocean", "hex": "#0077BE" }] }`)
  }
  const { collection, errors } = normalizeCollection(id, title, colors, label)
  if (errors.length) {
    const shown = errors.slice(0, 10)
    const more = errors.length > shown.length
      ? `\n  … and ${errors.length - shown.length} more`
      : ''
    throw new CliError(`Invalid collection file:\n${shown.map(e => `  • ${e}`).join('\n')}${more}`)
  }
  if (!collection.colors.length)
    throw new CliError(`${label}: the collection has no colors`)
  return collection
}

/** Every `*.json` in `<configDir>/collections/`. */
export function loadUserCollections(dir: string): Collection[] {
  const cdir = join(dir, 'collections')
  if (!existsSync(cdir))
    return []
  return readdirSync(cdir)
    .filter(f => f.toLowerCase().endsWith('.json'))
    .sort()
    .map(f => loadCollectionFile(join(cdir, f)))
}

/**
 * Resolve a `--collection` value (comma-separated ids and/or JSON paths)
 * against the available collections.
 */
export function selectCollections(spec: string[] | undefined, available: Collection[]): Collection[] {
  if (!spec || spec.length === 0)
    return available
  const out: Collection[] = []
  for (const item of spec.flatMap(s => s.split(',')).map(s => s.trim()).filter(Boolean)) {
    if (/\.json$/i.test(item) || item.includes('/') || item.includes('\\')) {
      // Report errors against the path as the user typed it.
      out.push(loadCollectionFile(resolve(item), item))
      continue
    }
    const found = available.find(c => c.id === item.toLowerCase())
    if (!found)
      throw new CliError(`Unknown collection "${item}". Available: ${available.map(c => c.id).join(', ')}`)
    out.push(found)
  }
  return [
    ...new Set(out),
  ]
}
