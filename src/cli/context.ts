import type { ColorLevel } from '../term/detect'
import type { Collection, ColorFormat, NamedColor } from '../types'
import process from 'node:process'
import { parse, parseAlpha } from '../core/parse'
import { find, suggest } from '../core/search'
import { builtinCollections } from '../data'
import { detectColorLevel } from '../term/detect'
import { COLOR_FORMATS } from '../types'
import { copyToClipboard } from './clipboard'
import { configDir, loadConfig, loadUserCollections, selectCollections } from './config'
import { CliError } from './errors'
import { primaryName } from './render'

export interface GlobalFlags {
  collection?: string | string[]
  limit?: number | string
  format?: string
  json?: boolean
  copy?: boolean
  color?: boolean
  lang?: string
}

export interface Ctx {
  level: ColorLevel
  json: boolean
  copy: boolean
  /** Effective limit (flag → config → 10). */
  limit: number
  /** True when `--limit` was passed explicitly. */
  limitSet: boolean
  format: ColorFormat
  lang: 'en' | 'native'
  collections: Collection[]
  /** Every collection that could be selected (built-in + user). */
  available: Collection[]
  out: (text: string) => void
  err: (text: string) => void
}

export function createContext(flags: GlobalFlags, env = process.env): Ctx {
  const dir = configDir(env)
  const config = loadConfig(dir)
  const available = [
    ...builtinCollections,
    ...loadUserCollections(dir),
  ]

  const spec = flags.collection === undefined
    ? config.collections
    : (Array.isArray(flags.collection)
        ? flags.collection
        : [flags.collection]).map(String)
  const collections = selectCollections(spec, available)

  let limit = config.limit ?? 10
  const limitSet = flags.limit !== undefined
  if (limitSet) {
    limit = Number(flags.limit)
    if (!Number.isInteger(limit) || limit <= 0)
      throw new CliError(`--limit must be a positive integer (got "${flags.limit}")`)
  }

  const format = (flags.format ?? config.format ?? 'hex') as ColorFormat
  if (!COLOR_FORMATS.includes(format))
    throw new CliError(`--format must be one of ${COLOR_FORMATS.join(', ')} (got "${flags.format}")`)

  const lang = (flags.lang ?? config.lang ?? 'en') as 'en' | 'native'
  if (lang !== 'en' && lang !== 'native')
    throw new CliError(`--lang must be "en" or "native" (got "${flags.lang}")`)

  const level = flags.color === false
    ? 0
    : detectColorLevel({ env, isTTY: !!process.stdout.isTTY })

  return {
    level,
    json: !!flags.json,
    copy: !!flags.copy,
    limit,
    limitSet,
    format,
    lang,
    collections,
    available,
    out: text => process.stdout.write(`${text}\n`),
    err: text => process.stderr.write(`${text}\n`),
  }
}

export interface Resolved {
  hex: string
  /** The named color the input resolved to, if it was a name. */
  named?: NamedColor
  input: string
}

/** saiki works on opaque colors, so say so instead of silently dropping alpha. */
function warnAlpha(ctx: Ctx, input: string, hex: string): void {
  const alpha = parseAlpha(input)
  if (alpha < 1)
    ctx.err(`saiki: warning: "${input}" is ${Math.round(alpha * 100)}% opaque; transparency is ignored, using ${hex}`)
}

/** Accept a color literal, or fall back to the best name match. */
export function resolveColor(ctx: Ctx, input: string): Resolved {
  const s = input.trim()
  const hex = parse(s, { bareHex: 'digits' })
  if (hex) {
    warnAlpha(ctx, s, hex)
    return { hex, input: s }
  }
  const [top] = find(s, { collections: ctx.collections, limit: 1 })
  if (top)
    return { hex: top.hex, named: top, input: s }
  // Letter-only bare hex (`facade`) and CSS names outside the selected collections.
  const late = parse(s, { cssNames: true })
  if (late) {
    warnAlpha(ctx, s, late)
    return { hex: late, input: s }
  }
  throw new CliError(`"${s}" is not a color, and no color name matches it${didYouMean(ctx, s)}`)
}

/** `. Did you mean Sakura or white?`, or nothing when no name is close. */
export function didYouMean(ctx: Ctx, query: string): string {
  const names = [
    ...new Set(suggest(query, { collections: ctx.collections }).map(c => primaryName(c, ctx.lang))),
  ].slice(0, 3)
  return names.length
    ? `. Did you mean ${names.join(' or ')}?`
    : ''
}

export function printJson(ctx: Ctx, command: string, data: Record<string, unknown>): void {
  ctx.out(JSON.stringify({ schema: 1, command, ...data }, null, 2))
}

export async function maybeCopy(ctx: Ctx, text: string | undefined): Promise<void> {
  if (!ctx.copy || !text)
    return
  const how = await copyToClipboard(text)
  if (!ctx.json) {
    if (how) {
      ctx.err(`  copied ${text.length > 60
        ? `${text.slice(0, 57)}…`
        : text}`)
    }
    else {
      ctx.err('  could not copy: no clipboard tool found (install wl-copy, xclip or xsel)')
    }
  }
}
