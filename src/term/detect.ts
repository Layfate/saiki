/** 0 = no color, 1 = ANSI 16, 2 = xterm 256, 3 = truecolor. */
export type ColorLevel = 0 | 1 | 2 | 3

export interface DetectInput {
  env: Record<string, string | undefined>
  isTTY: boolean
}

const TRUECOLOR_PROGRAMS = new Set([
  'iTerm.app',
  'vscode',
  'WezTerm',
  'Hyper',
  'ghostty',
  'Tabby',
  'rio',
  'WarpTerminal',
  'kitty',
])

/**
 * Pick a color level. Priority: NO_COLOR → FORCE_COLOR → truecolor hints
 * (COLORTERM, Windows Terminal, modern TERM_PROGRAM) → TERM *256* → 16 if TTY → none.
 */
export function detectColorLevel({ env, isTTY }: DetectInput): ColorLevel {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '')
    return 0
  const force = env.FORCE_COLOR
  if (force !== undefined) {
    if (force === '' || force === 'true')
      return 1
    if (force === 'false')
      return 0
    const n = Number.parseInt(force, 10)
    if (n >= 0 && n <= 3)
      return n as ColorLevel
  }
  if (!isTTY)
    return 0
  if (env.TERM === 'dumb')
    return 0
  const ct = env.COLORTERM?.toLowerCase()
  if (ct === 'truecolor' || ct === '24bit')
    return 3
  if (env.WT_SESSION || (env.TERM_PROGRAM && TRUECOLOR_PROGRAMS.has(env.TERM_PROGRAM)))
    return 3
  if (env.TERM && /-(?:kitty|ghostty|direct)$|^alacritty|^foot/.test(env.TERM))
    return 3
  if (env.TERM?.includes('256'))
    return 2
  return 1
}
