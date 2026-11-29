export type Key
  = | { type: 'char', ch: string }
    | { type: 'up' | 'down' | 'left' | 'right' | 'pageup' | 'pagedown' | 'home' | 'end' }
    | { type: 'enter' | 'escape' | 'backspace' | 'delete' | 'tab' | 'backtab' | 'ctrl-c' | 'ctrl-u' | 'ctrl-w' | 'ctrl-n' | 'ctrl-p' }

const SEQ: Record<string, Key['type']> = {
  '[A': 'up',
  '[B': 'down',
  '[C': 'right',
  '[D': 'left',
  'OA': 'up',
  'OB': 'down',
  'OC': 'right',
  'OD': 'left',
  '[5~': 'pageup',
  '[6~': 'pagedown',
  '[H': 'home',
  '[F': 'end',
  'OH': 'home',
  'OF': 'end',
  '[1~': 'home',
  '[4~': 'end',
  '[3~': 'delete',
  '[Z': 'backtab',
}

/** Split one raw-mode stdin chunk into keys. A lone ESC is the Escape key. */
export function parseKeys(data: string): Key[] {
  const keys: Key[] = []
  let i = 0
  while (i < data.length) {
    const ch = data[i]!
    if (ch === '\x1B') {
      if (i + 1 >= data.length) {
        keys.push({ type: 'escape' })
        i++
        continue
      }
      // CSI / SS3: ESC [ params final  or  ESC O final
      // eslint-disable-next-line no-control-regex
      const m = /^\x1B(\[[\d;]*[~A-Za-z]|O[A-Za-z])/.exec(data.slice(i))
      if (m) {
        // Drop modifier params (e.g. ESC[1;5A → [A).
        const seq = m[1]!.replace(/^\[1;\d+([A-Z])$/i, '[$1')
        const type = SEQ[seq]
        if (type)
          keys.push({ type } as Key)
        i += m[0].length
        continue
      }
      keys.push({ type: 'escape' })
      i++
      continue
    }
    i++
    switch (ch) {
      case '\r':
      case '\n':
        keys.push({ type: 'enter' })
        break
      case '\x7F':
      case '\b':
        keys.push({ type: 'backspace' })
        break
      case '\t':
        keys.push({ type: 'tab' })
        break
      case '\x03':
        keys.push({ type: 'ctrl-c' })
        break
      case '\x15':
        keys.push({ type: 'ctrl-u' })
        break
      case '\x17':
        keys.push({ type: 'ctrl-w' })
        break
      case '\x0E':
        keys.push({ type: 'ctrl-n' })
        break
      case '\x10':
        keys.push({ type: 'ctrl-p' })
        break
      default:
        if (ch >= ' ') {
          // Keep surrogate pairs together.
          const cp = data.codePointAt(i - 1)!
          const full = String.fromCodePoint(cp)
          if (full.length === 2)
            i++
          keys.push({ type: 'char', ch: full })
        }
    }
  }
  return keys
}
