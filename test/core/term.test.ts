import { describe, expect, it } from 'vitest'
import { bg, padEnd, stripAnsi, toAnsi16, toAnsi256, truncate, width } from '../../src/term/ansi'
import { detectColorLevel } from '../../src/term/detect'
import { table } from '../../src/term/table'

describe('detectColorLevel', () => {
  const d = (env: Record<string, string>, isTTY = true) => detectColorLevel({ env, isTTY })
  it('follows the documented priority', () => {
    expect(d({ NO_COLOR: '1', FORCE_COLOR: '3', COLORTERM: 'truecolor' })).toBe(0)
    expect(d({ FORCE_COLOR: '2' }, false)).toBe(2)
    expect(d({ FORCE_COLOR: '0', COLORTERM: 'truecolor' })).toBe(0)
    expect(d({ COLORTERM: 'truecolor' })).toBe(3)
    expect(d({ WT_SESSION: 'abc' })).toBe(3)
    expect(d({ TERM_PROGRAM: 'vscode' })).toBe(3)
    expect(d({ TERM: 'xterm-256color' })).toBe(2)
    expect(d({ TERM: 'xterm' })).toBe(1)
    expect(d({})).toBe(1)
    expect(d({}, false)).toBe(0)
    expect(d({ TERM: 'dumb' })).toBe(0)
    expect(d({ NO_COLOR: '', COLORTERM: '24bit' })).toBe(3)
  })
})

describe('aNSI fallback', () => {
  it('maps to the perceptually nearest palette entry', () => {
    expect(toAnsi16('#FF0000')).toBe(9)
    expect(toAnsi16('#000000')).toBe(0)
    expect(toAnsi16('#FFFFFF')).toBe(15)
    expect(toAnsi256('#FF0000')).toBe(196)
    expect(toAnsi256('#808080')).toBeGreaterThanOrEqual(232)
    expect(toAnsi256('#5F87AF')).toBe(67)
  })

  it('emits the right SGR per level', () => {
    expect(bg('#FF0000', 3, 'x')).toBe('\x1B[48;2;255;0;0mx\x1B[0m')
    expect(bg('#FF0000', 2, 'x')).toBe('\x1B[48;5;196mx\x1B[0m')
    expect(bg('#FF0000', 1, 'x')).toBe('\x1B[101mx\x1B[0m')
    expect(bg('#FF0000', 0, 'x')).toBe('x')
  })
})

describe('width/table', () => {
  it('counts CJK as two columns and ignores ANSI', () => {
    expect(width('桜')).toBe(2)
    expect(width('Sakura 桜')).toBe(9)
    expect(width('\x1B[1mab\x1B[22m')).toBe(2)
    expect(width(padEnd('桜', 5))).toBe(5)
    expect(truncate('Akashirotsurubami', 8)).toBe('Akashir…')
    expect(width(truncate('瑠璃色瑠璃色', 7))).toBeLessThanOrEqual(7)
  })

  it('aligns columns', () => {
    expect(stripAnsi(table([
      ['a', '桜', 'x'],
      ['bbb', 'c', 'y'],
    ]))).toBe('  a    桜  x\n  bbb  c   y')
  })
})
