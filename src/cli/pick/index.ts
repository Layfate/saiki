import type { NamedColor } from '../../types'
import type { Ctx } from '../context'
import type { Screen } from './render'
import process from 'node:process'
import { format } from '../../core/format'
import { bold, dim } from '../../term/ansi'
import { swatch } from '../../term/swatch'
import { copyToClipboard } from '../clipboard'
import { CliError } from '../errors'
import { displayNames } from '../render'
import { parseKeys } from './input'
import { pageSize, render } from './render'
import { initState, update } from './state'

const ENTER_ALT = '\x1B[?1049h\x1B[?25l'
const LEAVE_ALT = '\x1B[?25h\x1B[?1049l'

/** Interactive picker. Resolves with the chosen color, or null when cancelled. */
export function pick(ctx: Ctx): Promise<{ color: NamedColor, value: string } | null> {
  const { stdin, stdout } = process
  if (!stdin.isTTY || !stdout.isTTY)
    throw new CliError('`pick` needs an interactive terminal. Use `saiki find <name>` instead.')

  const state = initState(ctx.collections, ctx.format)
  const screen = (): Screen => ({
    rows: stdout.rows || 24,
    cols: stdout.columns || 80,
    level: ctx.level,
    lang: ctx.lang,
  })

  return new Promise((resolve) => {
    let restored = false
    const paint = () => stdout.write(render(state, screen()))

    function restore() {
      if (restored)
        return
      restored = true
      stdin.off('data', onData)
      stdout.off('resize', paint)
      process.off('SIGINT', onSignal)
      process.off('SIGTERM', onSignal)
      process.off('exit', restore)
      try {
        stdin.setRawMode(false)
      }
      catch {}
      stdin.pause()
      stdout.write(LEAVE_ALT)
    }

    function finish() {
      restore()
      resolve(state.chosen
        ? {
            color: state.chosen,
            value: format(state.chosen.hex, state.format),
          }
        : null)
    }

    function onSignal() {
      restore()
      process.exit(130)
    }

    function onData(data: string) {
      const page = pageSize(screen())
      for (const key of parseKeys(data)) {
        update(state, key, page)
        if (state.done)
          return finish()
      }
      paint()
    }

    process.on('SIGINT', onSignal)
    process.on('SIGTERM', onSignal)
    process.on('exit', restore)
    stdout.write(ENTER_ALT)
    stdin.setRawMode(true)
    stdin.setEncoding('utf8')
    stdin.on('data', onData)
    stdin.resume()
    stdout.on('resize', paint)
    paint()
  })
}

export async function runPick(ctx: Ctx): Promise<void> {
  const result = await pick(ctx)
  if (!result)
    return
  const how = await copyToClipboard(result.value)
  const [a, b] = displayNames(result.color, ctx.lang)
  const sw = swatch(result.color.hex, ctx.level, 4)
  const parts = [
    sw,
    bold(ctx.level, result.value),
    a,
    b,
    dim(ctx.level, how ? 'copied' : 'clipboard unavailable'),
  ]
  ctx.out(`  ${parts.filter(Boolean).join('  ')}`)
}
