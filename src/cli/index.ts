import type { GlobalFlags } from './context'
import process from 'node:process'
import { cac } from 'cac'
import { COLOR_FORMATS } from '../types'
import { runContrast } from './commands/contrast'
import { runExport } from './commands/export'
import { runFind } from './commands/find'
import { runInfo } from './commands/info'
import { runCollections, runList } from './commands/list'
import { runNear } from './commands/near'
import { runPalette } from './commands/palette'
import { runRandom } from './commands/random'
import { runScale } from './commands/scale'
import { runBatch, runSmart } from './commands/smart'
import { createContext } from './context'
import { CliError } from './errors'
import { readStdinLines } from './stdin'

declare const __VERSION__: string

const cli = cac('saiki')
function join(parts: string[] | string | undefined) {
  return (Array.isArray(parts)
    ? parts.join(' ')
    : parts ?? '').trim()
}
type Opts = GlobalFlags & Record<string, unknown>

cli
  .option('--collection <ids>', 'Collections to use: jp,css,xkcd, custom ids, or ./file.json')
  .option('--limit <n>', 'Max results')
  .option('--format <format>', `Value format: ${COLOR_FORMATS.join('|')}`)
  .option('--lang <lang>', 'Name to show first: en (romanized) | native')
  .option('--json', 'Machine-readable output ("schema": 1)')
  .option('--copy', 'Copy the main result to the clipboard')
  .option('--no-color', 'Disable colors (also respects NO_COLOR)')

cli
  .command('[...query]', 'Smart default: a color shows info + nearest names, anything else searches')
  .example('saiki sakura')
  .example('saiki "#3a7bd5"')
  .example('cat colors.txt | saiki --json')
  .action(async (query: string[], opts: Opts) => {
    const q = join(query)
    if (q)
      return runSmart(createContext(opts), q)
    if (!process.stdin.isTTY) {
      const lines = await readStdinLines()
      if (lines.length)
        return runBatch(createContext(opts), lines)
      return cli.outputHelp()
    }
    const ctx = createContext(opts)
    const { runPick } = await import('./pick')
    return runPick(ctx)
  })

cli.command('find <...name>', 'Fuzzy name search (kanji, romaji, English, tags)').action((n: string[], o: Opts) => runFind(createContext(o), join(n)))
cli.command('near <...color>', 'Nearest named colors (reverse lookup, ΔE2000)').action((c: string[], o: Opts) => runNear(createContext(o), join(c)))
cli.command('info <...color>', 'Every format, contrast, tints and shades').action((c: string[], o: Opts) => runInfo(createContext(o), join(c)))
cli.command('contrast <fg> <bg>', 'WCAG 2.x ratio + APCA Lc').action((f: string, b: string, o: Opts) => runContrast(createContext(o), f, b))
cli
  .command('palette <...color>', 'Color harmonies in OKLCH')
  .option('--scheme <scheme>', 'analogous|complementary|triadic|tetradic|split|mono', { default: 'analogous' })
  .option('--snap', 'Replace each color with its nearest named color')
  .action((c: string[], o: Opts) => runPalette(createContext(o), join(c), o as { scheme?: string, snap?: boolean }))
cli.command('scale <...color>', 'Tailwind-style 50–950 scale in OKLCH').action((c: string[], o: Opts) => runScale(createContext(o), join(c)))
cli
  .command('random', 'Random named colors')
  .option('-n <count>', 'How many', { default: 5 })
  .action((o: Opts) => runRandom(createContext(o), o as { n?: number }))
cli.command('list', 'List colors in the selected collections').action((o: Opts) => runList(createContext(o)))
cli.command('collections', 'List available collections').action((o: Opts) => runCollections(createContext(o)))
cli.command('pick', 'Interactive picker: filter as you type, Enter copies').action(async (o: Opts) => {
  const { runPick } = await import('./pick')
  return runPick(createContext(o))
})
cli
  .command('export <...query>', 'Export matches (or a color\'s scale) as css|scss|tailwind|json')
  .option('--to <target>', 'css|scss|tailwind|json', { default: 'css' })
  .option('--scale', 'Export the 50–950 scale of the top match')
  .option('--name <name>', 'Variable name for a scale export')
  .example('saiki export sakura --to tailwind')
  .example('saiki export "#3a7bd5" --to css --name brand')
  .action((q: string[], o: Opts) => runExport(createContext(o), join(q), o as { to?: string, scale?: boolean, name?: string }))

cli.help()
cli.version(__VERSION__)

async function main() {
  try {
    cli.parse(process.argv, { run: false })
    await cli.runMatchedCommand()
  }
  catch (e) {
    const err = e as Error
    const expected = e instanceof CliError || (e instanceof TypeError && err.message.startsWith('saiki:')) || err.name === 'CACError'
    const color = process.stderr.isTTY && !process.env.NO_COLOR
    const msg = expected
      ? err.message.replace(/^saiki: /, '')
      : (err.stack ?? String(e))
    process.stderr.write(`${color ? '\x1B[31m' : ''}saiki: ${msg}${color ? '\x1B[39m' : ''}\n`)
    process.exitCode = e instanceof CliError
      ? e.exitCode
      : expected ? 1 : 2
  }
}

void main()
