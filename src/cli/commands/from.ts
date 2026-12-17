import type { ExportTarget } from '../../core/export'
import type { Ctx } from '../context'
import { readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import process from 'node:process'
import { EXPORT_TARGETS, exportColors } from '../../core/export'
import { extractPalette } from '../../core/extract'
import { format } from '../../core/format'
import { nearest } from '../../core/nearest'
import { bold, dim } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { table } from '../../term/table'
import { maybeCopy, printJson } from '../context'
import { CliError } from '../errors'
import { colorJson, primaryName } from '../render'

export interface FromOpts {
  n?: number | string
  snap?: boolean
  to?: string
}

export async function runFrom(ctx: Ctx, path: string, opts: FromOpts = {}): Promise<void> {
  const count = Number(opts.n ?? 5)
  if (!Number.isInteger(count) || count < 1 || count > 32)
    throw new CliError(`-n must be an integer from 1 to 32 (got "${opts.n}")`)
  const to = opts.to as ExportTarget | undefined
  if (to !== undefined && !EXPORT_TARGETS.includes(to))
    throw new CliError(`--to must be one of ${EXPORT_TARGETS.join(', ')} (got "${opts.to}")`)

  let buf: Uint8Array
  try {
    buf = readFileSync(path)
  }
  catch (e) {
    throw new CliError(`Could not read ${path}: ${(e as NodeJS.ErrnoException).code === 'ENOENT'
      ? 'no such file'
      : (e as Error).message}`)
  }
  const { decodeImage } = await import('../image')
  const img = await decodeImage(buf, path)
  const colors = extractPalette(img.data, { count })
  if (!colors.length)
    throw new CliError(`${path}: the image has no opaque pixels`)

  const entries = colors.map((c) => {
    const [m] = nearest(c.hex, { collections: ctx.collections, k: 1 })
    const hex = opts.snap && m
      ? m.color.hex
      : c.hex
    return {
      ...c,
      hex,
      extracted: c.hex,
      near: m,
      value: format(hex, ctx.format),
    }
  })

  if (to) {
    const text = exportColors(entries.map((e, i) => ({
      name: e.near
        ? primaryName(e.near.color)
        : `color-${i + 1}`,
      value: e.value,
      hex: e.hex,
    })), to, {
      title: basename(path, extname(path)),
    })
    if (ctx.json && to !== 'json')
      printJson(ctx, 'from', { input: path, to, text })
    else process.stdout.write(text)
  }
  else if (ctx.json) {
    printJson(ctx, 'from', {
      input: path,
      width: img.width,
      height: img.height,
      snap: !!opts.snap,
      colors: entries.map(e => ({
        hex: e.hex,
        value: e.value,
        share: Math.round(e.share * 1e4) / 1e4,
        ...(opts.snap
          ? { extracted: e.extracted }
          : {}),
        nearest: e.near
          ? {
              ...colorJson(e.near.color, ctx.format),
              deltaE: e.near.deltaE,
            }
          : null,
      })),
    })
  }
  else {
    const L = ctx.level
    const strip = L
      ? `  ${entries.map(e => swatch(e.hex, L, Math.max(1, Math.round(e.share * 48)))).join('')}\n\n`
      : ''
    ctx.out(`\n  ${bold(L, path)} ${dim(L, `${img.width}×${img.height}, ${entries.length} colors${opts.snap ? ', snapped to named colors' : ''}`)}\n\n${strip}${table(entries.map(e => [
      swatch(e.hex, L),
      e.value,
      `${(e.share * 100).toFixed(1).padStart(4)}%`,
      e.near
        ? primaryName(e.near.color, ctx.lang)
        : '',
      e.near
        ? dim(L, e.near.color.collection)
        : '',
      e.near && !opts.snap
        ? dim(L, `ΔE ${e.near.deltaE.toFixed(2)}`)
        : '',
    ]))}\n`)
  }
  await maybeCopy(ctx, entries.map(e => e.value).join(' '))
}
