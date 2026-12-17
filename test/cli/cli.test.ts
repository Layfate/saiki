import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'

const bin = fileURLToPath(new URL('../../bin/saiki.mjs', import.meta.url))
const dist = fileURLToPath(new URL('../../dist/cli.mjs', import.meta.url))
const fixture = (p: string) => fileURLToPath(new URL(`../fixtures/${p}`, import.meta.url))

function run(args: string[], { input, configDir = fixture('empty-config'), env = {} }: { input?: string, configDir?: string, env?: Record<string, string> } = {}) {
  const r = spawnSync(process.execPath, [bin, ...args], {
    input: input ?? '',
    encoding: 'utf8',
    env: {
      ...process.env,
      NO_COLOR: '1',
      FORCE_COLOR: undefined,
      SAIKI_CONFIG_DIR: configDir,
      ...env,
    },
  })
  return { stdout: r.stdout, stderr: r.stderr, code: r.status }
}

const json = (args: string[], opts?: Parameters<typeof run>[1]) => JSON.parse(run([...args, '--json'], opts).stdout)

beforeAll(() => {
  if (!existsSync(dist))
    throw new Error('dist/cli.mjs is missing: run `pnpm build` before the CLI tests')
})

describe('smart default', () => {
  it('searches names', () => {
    expect(run(['sakura']).stdout).toMatchSnapshot()
  })

  it('shows info + nearest for a color', () => {
    expect(run(['#3a7bd5']).stdout).toMatchSnapshot()
  })

  it('treats bare hex with digits as a color and letter words as names', () => {
    expect(json(['3a7bd5']).command).toBe('info')
    expect(json(['facade']).command).toBe('find')
  })

  it('reads piped stdin, one item per line', () => {
    const out = JSON.parse(run(['--json'], { input: 'ruri\n#ff0000\n\n' }).stdout)
    expect(out.command).toBe('batch')
    expect(out.results.map((r: { kind: string }) => r.kind)).toEqual(['name', 'color'])
    expect(out.results[0].results[0].id).toBe('jp/ruri')
    expect(out.results[1].nearest[0].id).toBe('css/red')
  })

  it('prints help when stdin is empty and not a TTY', () => {
    expect(run([]).stdout).toMatch(/Usage:/)
  })
})

describe('commands', () => {
  it('find', () => {
    const out = json(['find', 'kōbai'])
    expect(out).toMatchObject({ schema: 1, command: 'find', query: 'kōbai' })
    expect(out.results[0]).toMatchObject({ id: 'jp/kohbai', name: '紅梅', value: '#E16B8C' })
    expect(out.results[0].oklab).toBeUndefined()
  })

  it('find exits 1 when nothing matches', () => {
    const r = run(['find', 'zzzzqqq'])
    expect(r.code).toBe(1)
    expect(r.stdout).toMatch(/no colors match/)
  })

  it('near', () => {
    expect(run([
      'near',
      '#3a7bd5',
      '--collection',
      'css',
      '--limit',
      '3',
    ]).stdout).toMatchSnapshot()
  })

  it('info by name', () => {
    const out = json(['info', 'nadeshiko'])
    expect(out.named.id).toBe('jp/nadeshiko')
    expect(out.hex).toBe('#DC9FB4')
    expect(out.nearest[0].deltaE).toBe(0)
  })

  it('contrast', () => {
    expect(run(['contrast', 'white', '#3a7bd5']).stdout).toMatchSnapshot()
    expect(json(['contrast', '#000', '#fff'])).toMatchObject({ wcag: 21, aaa: true })
  })

  it('palette', () => {
    expect(run([
      'palette',
      '#3a7bd5',
      '--scheme',
      'triadic',
      '--collection',
      'css',
    ]).stdout).toMatchSnapshot()
    const snapped = json([
      'palette',
      '#3a7bd5',
      '--scheme',
      'split',
      '--snap',
      '--collection',
      'jp',
    ])
    for (const c of snapped.colors)
      expect(c.hex).toBe(c.nearest.hex)
  })

  it('palette rejects unknown schemes', () => {
    const r = run(['palette', 'red', '--scheme', 'nope'])
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/--scheme must be one of/)
  })

  it('scale', () => {
    expect(run(['scale', '#3a7bd5']).stdout).toMatchSnapshot()
    const out = json(['scale', 'ruri', '--format', 'oklch'])
    expect(Object.keys(out.steps)).toHaveLength(11)
    expect(out.steps[out.anchor]).toMatch(/^oklch\(/)
  })

  it('random', () => {
    const out = json([
      'random',
      '-n',
      '4',
      '--collection',
      'css',
    ])
    expect(out.results).toHaveLength(4)
    expect(new Set(out.results.map((c: { id: string }) => c.id)).size).toBe(4)
  })

  it('list', () => {
    const out = json(['list', '--collection', 'css'])
    expect(out.collections[0].count).toBe(148)
    expect(out.collections[0].colors).toHaveLength(148)
    expect(json([
      'list',
      '--collection',
      'css',
      '--limit',
      '2',
    ]).collections[0].colors).toHaveLength(2)
  })

  it('export tailwind', () => {
    expect(run(['export', 'sakura', '--to', 'tailwind']).stdout).toBe(
      '@theme {\n  --color-sakura: #FEDFE1;\n  --color-sakuranezumi: #B19693;\n}\n',
    )
  })

  it('export a color scale', () => {
    expect(run([
      'export',
      '#3a7bd5',
      '--to',
      'scss',
      '--name',
      'brand',
    ]).stdout).toMatchSnapshot()
    const scaled = JSON.parse(run([
      'export',
      'ruri',
      '--scale',
      '--to',
      'json',
    ]).stdout)
    expect(Object.keys(scaled)[0]).toBe('ruri-50')
  })

  it('export tokens and gpl', () => {
    const tokens = JSON.parse(run(['export', 'sakura', '--to', 'tokens']).stdout)
    expect(tokens.color.sakura.$value.hex).toBe('#fedfe1')
    expect(run([
      'export',
      'sakura',
      '--to',
      'gpl',
      '--format',
      'oklch',
    ]).stdout).toBe(
      'GIMP Palette\nName: sakura\nColumns: 0\n#\n254 223 225\tSakura\n177 150 147\tSakuranezumi\n',
    )
    expect(run(['export', 'sakura', '--to', 'svg']).stderr).toContain('tokens, gpl')
  })

  it('--format and --lang', () => {
    const out = run([
      'find',
      'nadeshiko',
      '--format',
      'rgb',
      '--lang',
      'native',
      '--limit',
      '1',
    ]).stdout
    expect(out).toContain('rgb(220 159 180)')
    expect(out.indexOf('撫子')).toBeLessThan(out.indexOf('Nadeshiko'))
  })

  it('shows the English gloss next to the kanji', () => {
    expect(run([
      'find',
      'cherry blossom',
      '--limit',
      '1',
    ]).stdout).toContain('Sakura  桜 · Cherry blossom')
  })

  it('contrast --fix', () => {
    const out = json([
      'contrast',
      '#8a8a8a',
      'white',
      '--fix',
    ])
    expect(out.fix).toMatchObject({
      target: { metric: 'wcag', min: 4.5 },
      adjust: 'fg',
      result: { direction: 'darker', aa: true },
    })
    expect(out.fix.named).toHaveLength(3)
    expect(run([
      'contrast',
      '#8a8a8a',
      'white',
      '--fix',
    ]).stdout).toMatchSnapshot()
    expect(json([
      'contrast',
      'black',
      'white',
      '--fix',
      'aaa',
    ]).fix.result.direction).toBe('none')
    expect(json([
      'contrast',
      '#777',
      '#888',
      '--fix',
      '21',
    ]).fix.result).toBeNull()
    const bad = run([
      'contrast',
      'black',
      'white',
      '--fix',
      'xyz',
    ])
    expect(bad.code).toBe(1)
    expect(bad.stderr).toMatch(/--fix must be/)
  })

  it('mix', () => {
    expect(json(['mix', 'ruri', 'sakura']).colors).toHaveLength(1)
    const g = json([
      'mix',
      'white',
      'red',
      '--steps',
      '5',
      '--space',
      'oklch',
    ])
    expect(g.colors.map((c: { hex: string }) => c.hex)).toHaveLength(5)
    expect(g.colors[4].hex).toBe('#FF0000')
    expect(json([
      'mix',
      'black',
      'white',
      '--ratio',
      '0%',
    ]).colors[0].hex).toBe('#000000')
    expect(run(['mix', 'white', 'red', '--steps', '4']).stdout).toMatchSnapshot()
  })

  it('cvd exits 1 when colors become hard to tell apart', () => {
    const bad = run(['cvd', 'red', 'green'])
    expect(bad.code).toBe(1)
    expect(bad.stdout).toMatch(/hard to tell apart/)
    const ok = run(['cvd', 'black', 'white,ruri'])
    expect(ok.code).toBe(0)
    expect(json(['cvd', 'ruri']).colors[0].simulated).toHaveProperty('deuteranopia')
  })

  it('from extracts dominant colors from PNG and JPEG', () => {
    const p = json([
      'from',
      fixture('images/three.png'),
      '-n',
      '3',
    ])
    expect(p.colors.map((c: { hex: string, share: number }) => [c.hex, c.share])).toEqual([
      ['#005CAF', 0.5],
      ['#FEDFE1', 0.3],
      ['#FFFFFF', 0.2],
    ])
    expect(p.colors[0].nearest.id).toBe('jp/ruri')
    expect(run([
      'from',
      fixture('images/three.jpg'),
      '-n',
      '3',
      '--snap',
      '--to',
      'tailwind',
    ]).stdout).toBe(
      '@theme {\n  --color-ruri: #005CAF;\n  --color-sakura: #FEDFE1;\n  --color-white: #FFFFFF;\n}\n',
    )
    const bad = run([
      'from',
      fixture('bad-collection.json'),
    ])
    expect(bad.code).toBe(1)
    expect(bad.stderr).toMatch(/saiki reads PNG and JPEG/)
  })
})

describe('kana and typos', () => {
  it('accepts kana wherever a color name goes', () => {
    expect(json(['さくら']).results[0].id).toBe('jp/sakura')
    expect(json(['scale', 'るり']).hex).toBe('#005CAF')
  })

  it('suggests names when nothing matches, and still exits 1', () => {
    const r = run(['sakurra'])
    expect(r.code).toBe(1)
    expect(r.stdout).toMatch(/no colors match "sakurra"\n\n {2}did you mean\n.*#FEDFE1.*Sakura/)
    const out = json(['sakurra'])
    expect(out.results).toEqual([])
    expect(out.suggestions[0]).toMatchObject({ id: 'jp/sakura', value: '#FEDFE1' })
    expect(json(['zzzzqqq']).suggestions).toEqual([])
    expect(json(['sakura']).suggestions).toBeUndefined()
  })

  it('never uses a guess as a color', () => {
    for (const args of [
      ['contrast', 'whiet', 'black'],
      ['scale', 'whiet'],
      ['export', 'whiet'],
    ]) {
      const r = run(args)
      expect(r.code, args.join(' ')).toBe(1)
      expect(r.stdout).toBe('')
      expect(r.stderr).toMatch(/Did you mean white/)
    }
  })
})

describe('output and input edge cases', () => {
  it('from --to honors --json', () => {
    const image = fixture('images/three.png')
    const out = json(['from', image, '--to', 'css'])
    expect(out).toMatchObject({
      schema: 1,
      command: 'from',
      input: image,
      to: 'css',
    })
    expect(out.text).toBe(run(['from', image, '--to', 'css']).stdout)
    // The json target is already machine-readable, as in `export`.
    expect(json(['from', image, '--to', 'json'])).toMatchObject({ ruri: '#005CAF' })
  })

  it('warns on stderr when transparency is ignored', () => {
    const r = run([
      'contrast',
      '#00000080',
      'white',
      '--json',
    ])
    expect(r.code).toBe(0)
    expect(JSON.parse(r.stdout).fg).toBe('#000000')
    expect(r.stderr).toMatch(/"#00000080" is 50% opaque.*using #000000/)
    expect(run(['near', 'rgb(255 0 0 / 0.25)']).stderr).toMatch(/25% opaque/)
    for (const opaque of [
      '#000000ff',
      'rgb(0 0 0 / 1)',
      '#000',
      'ruri',
    ])
      expect(run(['near', opaque]).stderr, opaque).toBe('')
  })

  it('exits quietly when the reader closes the pipe', async () => {
    const child = spawn(process.execPath, [bin, 'list'], {
      env: {
        ...process.env,
        NO_COLOR: '1',
        SAIKI_CONFIG_DIR: fixture('empty-config'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.destroy()
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', d => stderr += d)
    const [code] = await once(child, 'close')
    expect(stderr).toBe('')
    expect(code).toBe(0)
  })
})

describe('errors', () => {
  it('unknown color', () => {
    const r = run(['info', 'qqqqzzzz'])
    expect(r.code).toBe(1)
    expect(r.stderr).toBe('saiki: "qqqqzzzz" is not a color, and no color name matches it\n')
  })

  it('unknown collection', () => {
    const r = run(['sakura', '--collection', 'nope'])
    expect(r.stderr).toBe('saiki: Unknown collection "nope". Available: jp, css, xkcd\n')
  })

  it('bad flags', () => {
    expect(run(['sakura', '--limit', '0']).stderr).toMatch(/--limit must be a positive integer/)
    expect(run(['sakura', '--format', 'rgba']).stderr).toMatch(/--format must be one of hex, rgb/)
  })
})

describe('config and custom collections', () => {
  it('loads config defaults and user collections', () => {
    const out = json(['find', 'acme'], {
      configDir: fixture('config-ok'),
    })
    expect(out.results.map((c: { id: string }) => c.id)).toEqual(['brand/acme-ocean', 'brand/acme-sunset'])
    const list = json(['collections'], {
      configDir: fixture('config-ok'),
    })
    expect(list.collections.map((c: { id: string }) => c.id)).toEqual(['jp', 'css', 'xkcd', 'brand'])
    // config limit = 3
    expect(json(['find', 'a'], {
      configDir: fixture('config-ok'),
    }).results).toHaveLength(3)
  })

  it('--collection accepts a JSON file path', () => {
    const r = run([
      'find',
      'fine',
      '--collection',
      fixture('bad-collection.json'),
    ])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain('Invalid collection file:')
    expect(r.stderr).toContain('colors[1] ("Broken"): "#12345G" is not a valid color')
    expect(r.stderr).toContain('colors[2] is missing a "name"')
  })

  it('reports every config problem at once', () => {
    const r = run(['sakura'], {
      configDir: fixture('config-bad'),
    })
    expect(r.code).toBe(1)
    expect(r.stderr).toContain('"format" must be one of')
    expect(r.stderr).toContain('"limit" must be a positive integer')
    expect(r.stderr).toContain('unknown key "colour"')
  })
})

describe('terminal color levels', () => {
  it('uses 16-color fallback when forced', () => {
    const r = run(['find', 'ruri', '--limit', '1'], {
      env: { NO_COLOR: '', FORCE_COLOR: '1' },
    })
    // eslint-disable-next-line no-control-regex
    expect(r.stdout).toMatch(/\x1B\[(4|10)\dm/)
    expect(r.stdout).not.toMatch(/48;2;/)
  })

  it('uses truecolor when forced', () => {
    const r = run(['find', 'ruri', '--limit', '1'], {
      env: { NO_COLOR: '', FORCE_COLOR: '3' },
    })
    expect(r.stdout).toContain('\x1B[48;2;0;92;175m')
  })

  it('--no-color wins over FORCE_COLOR', () => {
    const r = run(['find', 'ruri', '--no-color'], {
      env: { NO_COLOR: '', FORCE_COLOR: '3' },
    })
    expect(r.stdout).not.toContain('\x1B[')
  })
})

describe('completion', () => {
  const shells = ['bash', 'zsh', 'fish', 'pwsh']

  it.each(shells)('%s script lists every command and value hint', (shell) => {
    const r = run(['completion', shell])
    expect(r.code).toBe(0)
    for (const word of [
      'find',
      'contrast',
      'export',
      'completion',
      'collection',
      'tokens',
      'triadic',
      'aa-large',
      'oklch',
    ])
      expect(r.stdout).toContain(word)
  })

  it('accepts powershell as an alias and rejects unknown shells', () => {
    expect(run(['completion', 'powershell']).stdout).toContain('Register-ArgumentCompleter')
    const r = run(['completion', 'tcsh'])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain('bash, zsh, fish, pwsh')
  })

  const hasBash = spawnSync('bash', ['--version']).status === 0
  it.skipIf(!hasBash)('bash script completes commands, flags and values', () => {
    const script = run(['completion', 'bash']).stdout
    // The script goes through stdin: Windows mangles long multi-line arguments.
    const probe = (...words: string[]) => spawnSync('bash', ['-s', '--', ...words], {
      input: `${script}\nCOMP_WORDS=("$@"); COMP_CWORD=$(( \${#COMP_WORDS[@]} - 1 )); _saiki; echo "\${COMPREPLY[*]}"\n`,
      encoding: 'utf8',
    }).stdout.trim()
    expect(probe('saiki', 'ex')).toBe('export')
    expect(probe('saiki', 'export', '--to', 't')).toBe('tailwind tokens')
    expect(probe('saiki', '--format', 'rgb', 'palette', '--sc')).toBe('--scheme')
    expect(probe('saiki', 'completion', '')).toBe('bash zsh fish pwsh')
  })
})
