import type { CAC } from 'cac'

/** Shells `saiki completion` can write a script for. */
export const SHELLS = ['bash', 'zsh', 'fish', 'pwsh'] as const
export type Shell = typeof SHELLS[number]

interface Flag {
  /** Every spelling, e.g. `['-n']` or `['--to']`. */
  names: string[]
  description: string
  /** `none`: a switch; `required`: `--to <x>`; `optional`: `--fix [x]`. */
  arg: 'none' | 'required' | 'optional'
  /** Values to offer for the argument. */
  values?: readonly string[]
}

interface Cmd {
  name: string
  description: string
  flags: Flag[]
  /** What to offer for positional arguments. */
  positional?: 'files' | readonly string[]
}

export interface CompletionSpec {
  commands: Cmd[]
  global: Flag[]
}

export interface SpecHints {
  /** Values per flag name (`--to`), optionally per command (`export --to`). */
  values: Record<string, readonly string[]>
  positional: Record<string, 'files' | readonly string[]>
}

function flagOf(rawName: string, description: string, cmd: string, hints: SpecHints): Flag {
  const head = rawName.replace(/[<[].*$/, '')
  const names = head.split(/[,\s]+/).filter(n => n.startsWith('-'))
  const arg = rawName.includes('<')
    ? 'required'
    : rawName.includes('[')
      ? 'optional'
      : 'none'
  const key = names.at(-1)!
  const values = arg === 'none'
    ? undefined
    : hints.values[`${cmd} ${key}`] ?? hints.values[key]
  return {
    names,
    description,
    arg,
    ...(values
      ? { values }
      : {}),
  }
}

/** Read commands and flags straight from the cac instance, so completions never drift. */
export function buildSpec(cli: CAC, hints: SpecHints): CompletionSpec {
  const global = cli.globalCommand.options
    .filter(o => !['--help', '--version'].some(n => o.rawName.includes(n)))
    .map(o => flagOf(o.rawName, o.description, '', hints))
  global.push(
    {
      names: ['-h', '--help'],
      description: 'Show help',
      arg: 'none',
    },
    {
      names: ['-v', '--version'],
      description: 'Show the version',
      arg: 'none',
    },
  )
  const commands = cli.commands
    .filter(c => c.name && !c.name.startsWith('...'))
    .map(c => ({
      name: c.name,
      description: c.description,
      flags: c.options.map(o => flagOf(o.rawName, o.description, c.name, hints)),
      ...(hints.positional[c.name]
        ? { positional: hints.positional[c.name] }
        : {}),
    }))
  return { commands, global }
}

const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const words = (xs: readonly string[]) => xs.join(' ')
const valueFlags = (flags: Flag[]) => flags.filter(f => f.arg === 'required')

function bash(spec: CompletionSpec): string {
  const all = (c?: Cmd) => [
    ...(c?.flags ?? []),
    ...spec.global,
  ]
  const valueCase = (flags: Flag[]) => {
    const lines: string[] = []
    for (const f of flags.filter(f => f.arg !== 'none')) {
      const pat = f.names.join('|')
      if (f.values)
        lines.push(`      ${pat}) COMPREPLY=($(compgen -W ${sq(words(f.values))} -- "$cur")); return ;;`)
      else if (f.arg === 'required')
        lines.push(`      ${pat}) return ;;`)
    }
    return lines.join('\n')
  }
  const skip = [
    ...new Set(spec.commands.flatMap(c => valueFlags(all(c))).flatMap(f => f.names)),
  ].join('|')
  return `# saiki bash completion. Load it from ~/.bashrc:
#   eval "$(saiki completion bash)"
_saiki() {
  local cur prev cmd="" i
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  for ((i = 1; i < COMP_CWORD; i++)); do
    case "\${COMP_WORDS[i]}" in
      ${skip}) ((i++)) ;;
      -*) ;;
      *) cmd="\${COMP_WORDS[i]}"; break ;;
    esac
  done
  case "$cmd" in
${spec.commands.map(c => `    ${c.name})
      case "$prev" in
${valueCase(all(c))}
      esac ;;`).join('\n')}
    *)
      case "$prev" in
${valueCase(spec.global)}
      esac ;;
  esac
  if [[ "$cur" == -* ]]; then
    local opts
    case "$cmd" in
${spec.commands.map(c => `      ${c.name}) opts=${sq(words(all(c).flatMap(f => f.names)))} ;;`).join('\n')}
      *) opts=${sq(words(spec.global.flatMap(f => f.names)))} ;;
    esac
    COMPREPLY=($(compgen -W "$opts" -- "$cur"))
    return
  fi
  case "$cmd" in
    "") COMPREPLY=($(compgen -W ${sq(words(spec.commands.map(c => c.name)))} -- "$cur")) ;;
${spec.commands.filter(c => c.positional).map(c => c.positional === 'files'
  ? `    ${c.name}) compopt -o filenames 2>/dev/null; COMPREPLY=($(compgen -f -- "$cur")) ;;`
  : `    ${c.name}) COMPREPLY=($(compgen -W ${sq(words(c.positional as readonly string[]))} -- "$cur")) ;;`).join('\n')}
  esac
}
complete -F _saiki saiki
`
}

function zsh(spec: CompletionSpec): string {
  // _arguments specs: escape the characters that end a description.
  const esc = (s: string) => s.replace(/[[\]:\\]/g, m => `\\${m}`)
  const arg = (f: Flag) => {
    if (f.arg === 'none')
      return ''
    const name = f.names.at(-1)!.replace(/^-+/, '')
    const action = f.values
      ? `(${f.values.join(' ')})`
      : ' '
    return f.arg === 'optional'
      ? `::${name}:${action}`
      : `:${name}:${action}`
  }
  const specs = (flags: Flag[]) => flags.map((f) => {
    const desc = `[${esc(f.description)}]${arg(f)}`
    return f.names.length > 1
      ? `${sq(`(${f.names.join(' ')})`)}{${f.names.join(',')}}${sq(desc)}`
      : sq(`${f.names[0]}${f.arg === 'optional'
          ? '='
          : ''}${desc}`)
  })
  const pos = (c: Cmd) => c.positional === 'files'
    ? [
        sq('*:file:_files'),
      ]
    : c.positional
      ? [
          sq(`*:value:(${c.positional.join(' ')})`),
        ]
      : []
  return `#compdef saiki
# saiki zsh completion. Either load it from ~/.zshrc (after compinit):
#   eval "$(saiki completion zsh)"
# or save it as _saiki in a directory on your $fpath.
_saiki() {
  local -a global commands
  global=(
${specs(spec.global).map(s => `    ${s}`).join('\n')}
  )
  commands=(
${spec.commands.map(c => `    ${sq(`${c.name}:${c.description}`)}`).join('\n')}
  )
  local curcontext="$curcontext" state line
  _arguments -C $global '1: :->command' '*:: :->args' && return
  case $state in
    command) _describe -t commands 'saiki command' commands ;;
    args)
      case $words[1] in
${spec.commands.map(c => `        ${c.name}) _arguments $global ${[
  ...specs(c.flags),
  ...pos(c),
].join(' ')} ;;`).join('\n')}
      esac ;;
  esac
}
if [[ $zsh_eval_context[-1] == loadautofunc ]]; then
  _saiki "$@"
else
  compdef _saiki saiki
fi
`
}

function fish(spec: CompletionSpec): string {
  const line = (f: Flag, cond?: string) => {
    const parts = ['complete -c saiki']
    if (cond)
      parts.push(`-n ${sq(cond)}`)
    for (const n of f.names) {
      parts.push(n.startsWith('--')
        ? `-l ${n.slice(2)}`
        : `-s ${n.slice(1)}`)
    }
    if (f.arg === 'required')
      parts.push('-x')
    if (f.values)
      parts.push(`-a ${sq(words(f.values))}`)
    parts.push(`-d ${sq(f.description)}`)
    return parts.join(' ')
  }
  const names = words(spec.commands.map(c => c.name))
  return `# saiki fish completion. Save it with:
#   saiki completion fish > ~/.config/fish/completions/saiki.fish
complete -c saiki -f
${spec.commands.map(c => `complete -c saiki -n ${sq(`not __fish_seen_subcommand_from ${names}`)} -a ${c.name} -d ${sq(c.description)}`).join('\n')}
${spec.global.map(f => line(f)).join('\n')}
${spec.commands.flatMap(c => [
  ...c.flags.map(f => line(f, `__fish_seen_subcommand_from ${c.name}`)),
  ...(c.positional === 'files'
    ? [`complete -c saiki -n ${sq(`__fish_seen_subcommand_from ${c.name}`)} -F`]
    : c.positional
      ? [`complete -c saiki -n ${sq(`__fish_seen_subcommand_from ${c.name}`)} -a ${sq(words(c.positional))}`]
      : []),
]).join('\n')}
`
}

function pwsh(spec: CompletionSpec): string {
  const ps = (s: string) => `'${s.replace(/'/g, '\'\'')}'`
  const arr = (xs: readonly string[]) => `@(${xs.map(ps).join(', ')})`
  // Items are 'name<TAB>tooltip' strings: nested arrays flatten in PowerShell.
  const flagTable = (flags: Flag[]) => arr(flags.flatMap(f => f.names.map(n => `${n}\t${f.description}`)))
  const valueEntries = new Map<string, readonly string[]>()
  const requiredNames = new Set<string>()
  for (const c of [
    { name: '', flags: spec.global } as Cmd,
    ...spec.commands,
  ]) {
    for (const f of c.flags) {
      for (const n of f.names) {
        if (f.arg === 'required')
          requiredNames.add(n)
        if (f.values) {
          valueEntries.set(c.name
            ? `${c.name} ${n}`
            : n, f.values)
        }
      }
    }
  }
  return `# saiki PowerShell completion. Load it from your $PROFILE:
#   saiki completion pwsh | Out-String | Invoke-Expression
Register-ArgumentCompleter -Native -CommandName saiki, saiki.cmd -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)
  $commands = [ordered]@{
${spec.commands.map(c => `    ${ps(c.name)} = ${ps(c.description)}`).join('\n')}
  }
  $global = ${flagTable(spec.global)}
  $flags = @{
${spec.commands.map(c => `    ${ps(c.name)} = ${flagTable(c.flags)}`).join('\n')}
  }
  $values = @{
${[...valueEntries].map(([k, v]) => `    ${ps(k)} = ${arr(v)}`).join('\n')}
  }
  $takesValue = ${arr([...requiredNames])}
  $positional = @{
${spec.commands.filter(c => c.positional && c.positional !== 'files').map(c => `    ${ps(c.name)} = ${arr(c.positional as readonly string[])}`).join('\n')}
  }

  # Words before the one being completed.
  $words = @($commandAst.CommandElements | Select-Object -Skip 1 | Where-Object { $_.Extent.EndOffset -lt $cursorPosition } | ForEach-Object { $_.ToString() })
  $cmd = ''
  for ($i = 0; $i -lt $words.Count; $i++) {
    $w = $words[$i]
    if ($takesValue -contains $w) { $i++; continue }
    if ($w.StartsWith('-')) { continue }
    $cmd = $w; break
  }
  $prev = if ($words.Count) { $words[-1] } else { '' }

  $offer = {
    param($items, $type)
    foreach ($item in $items) {
      $text, $tip = $item -split [char]9, 2
      if (-not $tip) { $tip = $text }
      if ($text -like "$wordToComplete*") {
        [System.Management.Automation.CompletionResult]::new($text, $text, $type, $tip)
      }
    }
  }

  $list = $values["$cmd $prev"]
  if (-not $list) { $list = $values[$prev] }
  if ($list) { return & $offer $list 'ParameterValue' }
  if ($takesValue -contains $prev) { return }
  if ($wordToComplete.StartsWith('-')) {
    $all = @($global)
    if ($cmd -and $flags.Contains($cmd)) { $all = @($flags[$cmd]) + $all }
    return & $offer $all 'ParameterName'
  }
  if (-not $cmd) {
    return & $offer @($commands.Keys | ForEach-Object { $_ + [char]9 + $commands[$_] }) 'Command'
  }
  if ($positional.Contains($cmd)) { return & $offer $positional[$cmd] 'ParameterValue' }
}
`
}

export function completionScript(shell: Shell, spec: CompletionSpec): string {
  switch (shell) {
    case 'bash': return bash(spec)
    case 'zsh': return zsh(spec)
    case 'fish': return fish(spec)
    case 'pwsh': return pwsh(spec)
  }
}
