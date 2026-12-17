import type { ContrastOpts } from './commands/contrast'
import type { FromOpts } from './commands/from'
import type { MixOpts } from './commands/mix'
import type { GlobalFlags } from './context'
import process from 'node:process'
import { cac } from 'cac'
import { EXPORT_TARGETS } from '../core/export'
import { MIX_SPACES } from '../core/mix'
import { PALETTE_SCHEMES } from '../core/palette'
import { COLOR_FORMATS } from '../types'
import { runContrast } from './commands/contrast'
import { runCvd } from './commands/cvd'
import { runExport } from './commands/export'
import { runFind } from './commands/find'
import { runFrom } from './commands/from'
import { runInfo } from './commands/info'
import { runCollections, runList } from './commands/list'
import { runMix } from './commands/mix'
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
cli
  .command('contrast <fg> <bg>', 'WCAG 2.x ratio + APCA Lc')
  .option('--fix [target]', 'Suggest the closest passing color: aa (default), aa-large, aaa, a ratio like 4.5, or lc60')
  .option('--adjust <side>', 'Which color --fix changes: fg (default) or bg')
  .example('saiki contrast "#8a8a8a" white --fix')
  .example('saiki contrast white ruri --fix aaa --adjust bg')
  .action((f: string, b: string, o: Opts) => runContrast(createContext(o), f, b, o as ContrastOpts))
cli
  .command('palette <...color>', 'Color harmonies in OKLCH')
  .option('--scheme <scheme>', 'analogous|complementary|triadic|tetradic|split|mono', { default: 'analogous' })
  .option('--snap', 'Replace each color with its nearest named color')
  .action((c: string[], o: Opts) => runPalette(createContext(o), join(c), o as { scheme?: string, snap?: boolean }))
cli
  .command('from <image>', 'Dominant colors of a PNG or JPEG, with their nearest names')
  .option('-n <count>', 'How many colors (default 5)')
  .option('--snap', 'Replace each color with its nearest named color')
  .option('--to <target>', `Print as ${EXPORT_TARGETS.join('|')} instead`)
  .example('saiki from photo.jpg')
  .example('saiki from photo.jpg -n 8 --snap --to tailwind')
  .action((p: string, o: Opts) => runFrom(createContext(o), p, o as FromOpts))
cli
  .command('cvd <...colors>', 'Color-blindness simulation; flags pairs that become hard to tell apart')
  .example('saiki cvd ruri sakura "#3a7bd5"')
  .action((c: string[], o: Opts) => runCvd(createContext(o), c))
cli
  .command('mix <a> <b>', 'Mix two colors, or blend a gradient between them')
  .option('--ratio <t>', 'How much of b: 0–1 or a percentage (default 0.5)')
  .option('--steps <n>', 'A gradient of n colors from a to b instead')
  .option('--space <space>', 'oklab (default) | oklch')
  .example('saiki mix ruri sakura')
  .example('saiki mix "#3a7bd5" white --steps 6 --space oklch')
  .action((a: string, b: string, o: Opts) => runMix(createContext(o), a, b, o as MixOpts))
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
  .command('export <...query>', 'Export matches (or a color\'s scale) as CSS, SCSS, Tailwind, JSON, design tokens or a GIMP palette')
  .option('--to <target>', EXPORT_TARGETS.join('|'), { default: 'css' })
  .example('saiki export ruri --scale --to tokens > tokens.json')
  .example('saiki export sakura --limit 20 --to gpl > sakura.gpl')
  .option('--scale', 'Export the 50–950 scale of the top match')
  .option('--name <name>', 'Variable name for a scale export')
  .example('saiki export sakura --to tailwind')
  .example('saiki export "#3a7bd5" --to css --name brand')
  .action((q: string[], o: Opts) => runExport(createContext(o), join(q), o as { to?: string, scale?: boolean, name?: string }))

cli
  .command('completion <shell>', 'Print a shell completion script: bash|zsh|fish|pwsh')
  .example('eval "$(saiki completion bash)"')
  .example('saiki completion fish > ~/.config/fish/completions/saiki.fish')
  .example('saiki completion pwsh | Out-String | Invoke-Expression')
  .action(async (shell: string) => {
    const { buildSpec, completionScript, SHELLS } = await import('./completion')
    const sh = shell === 'powershell'
      ? 'pwsh'
      : shell
    if (!(SHELLS as readonly string[]).includes(sh))
      throw new CliError(`Unknown shell "${shell}": use ${SHELLS.join(', ')}`)
    const spec = buildSpec(cli, {
      values: {
        '--collection': ['jp', 'css', 'xkcd'],
        '--format': COLOR_FORMATS,
        '--lang': ['en', 'native'],
        '--to': EXPORT_TARGETS,
        '--scheme': PALETTE_SCHEMES,
        '--fix': ['aa', 'aa-large', 'aaa'],
        '--adjust': ['fg', 'bg'],
        '--space': MIX_SPACES,
      },
      positional: { from: 'files', completion: SHELLS },
    })
    process.stdout.write(completionScript(sh as (typeof SHELLS)[number], spec))
  })

cli.help()
cli.version(__VERSION__)

// `saiki list | head`: the reader closing the pipe early isn't an error.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code !== 'EPIPE')
      throw e
  })
}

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
