import { describe, expect, it } from 'vitest'
import { parseKeys } from '../../src/cli/pick/input'
import { pageSize, render } from '../../src/cli/pick/render'
import { initState, update } from '../../src/cli/pick/state'
import { builtinCollections } from '../../src/data'
import { stripAnsi, width } from '../../src/term/ansi'

describe('parseKeys', () => {
  it('splits mixed input', () => {
    expect(parseKeys('ab\x1B[A\x1B[B\r')).toEqual([
      { type: 'char', ch: 'a' },
      { type: 'char', ch: 'b' },
      { type: 'up' },
      { type: 'down' },
      { type: 'enter' },
    ])
  })

  it('handles escape, tab, backtab, ctrl keys, modifiers and kanji', () => {
    expect(parseKeys('\x1B')).toEqual([
      { type: 'escape' },
    ])
    expect(parseKeys('\t\x1B[Z\x03\x7F\x15')).toEqual([
      { type: 'tab' },
      { type: 'backtab' },
      { type: 'ctrl-c' },
      { type: 'backspace' },
      { type: 'ctrl-u' },
    ])
    expect(parseKeys('\x1B[1;5A\x1BOB\x1B[5~')).toEqual([
      { type: 'up' },
      { type: 'down' },
      { type: 'pageup' },
    ])
    expect(parseKeys('桜𠮷')).toEqual([
      { type: 'char', ch: '桜' },
      { type: 'char', ch: '𠮷' },
    ])
  })
})

describe('picker state', () => {
  it('filters as you type and keeps the selection in view', () => {
    const s = initState(builtinCollections, 'hex')
    expect(s.results.length).toBe(1347)
    for (const k of parseKeys('ruri'))
      update(s, k, 10)
    expect(s.results[0]?.id).toBe('jp/ruri')
    for (let i = 0; i < 5; i++)
      update(s, { type: 'down' }, 10)
    expect(s.sel).toBe(Math.min(5, s.results.length - 1))
    update(s, { type: 'backspace' }, 10)
    expect(s.query).toBe('rur')
    update(s, { type: 'ctrl-u' }, 10)
    expect(s.query).toBe('')
    update(s, { type: 'end' }, 10)
    expect(s.scroll).toBe(s.sel - 9)
  })

  it('finds kana, and offers guesses for a typo', () => {
    const s = initState(builtinCollections, 'hex')
    const type = (text: string) => {
      update(s, { type: 'ctrl-u' }, 10)
      for (const k of parseKeys(text))
        update(s, k, 10)
      return stripAnsi(render(s, {
        rows: 20,
        cols: 120,
        level: 3,
        lang: 'en',
      }))
    }
    expect(type('さくら')).not.toContain('did you mean')
    expect(s.results[0]?.id).toBe('jp/sakura')
    expect(type('sakurra')).toContain('no match, did you mean')
    expect(s.results[0]?.id).toBe('jp/sakura')
    expect(type('zzzzqqq')).toContain('no matches')
    expect(s.results).toEqual([])
  })

  it('cycles format and collection', () => {
    const s = initState(builtinCollections, 'hex')
    update(s, { type: 'tab' }, 10)
    expect(s.format).toBe('rgb')
    update(s, { type: 'backtab' }, 10)
    expect(s.results.every(c => c.collection === 'jp')).toBe(true)
    update(s, { type: 'backtab' }, 10)
    update(s, { type: 'backtab' }, 10)
    update(s, { type: 'backtab' }, 10)
    expect(s.collection).toBe(-1)
  })

  it('enter chooses, escape cancels', () => {
    const s = initState(builtinCollections, 'hex')
    for (const k of parseKeys('sakura\r'))
      update(s, k, 10)
    expect(s.done).toBe(true)
    expect(s.chosen?.id).toBe('jp/sakura')
    const t = initState(builtinCollections, 'hex')
    update(t, { type: 'escape' }, 10)
    expect(t).toMatchObject({ done: true, chosen: null })
  })

  it('filters every collection in a few milliseconds', () => {
    const s = initState(builtinCollections, 'hex')
    const t = performance.now()
    for (const k of parseKeys('akashiro'))
      update(s, k, 20)
    expect((performance.now() - t) / 8).toBeLessThan(16)
  })
})

describe('picker render', () => {
  it.each([
    [24, 80],
    [40, 120],
    [10, 40],
  ])('fits a %ix%i screen', (rows, cols) => {
    const s = initState(builtinCollections, 'hex')
    for (const k of parseKeys('ao'))
      update(s, k, pageSize({ rows, cols, level: 3, lang: 'en' }))
    for (const level of [0, 1, 3] as const) {
      const frame = render(s, { rows, cols, level, lang: 'en' })
      const lines = frame.split('\r\n')
      expect(lines.length).toBeLessThanOrEqual(rows)
      for (const line of lines)
        expect(width(stripAnsi(line)), JSON.stringify(stripAnsi(line))).toBeLessThanOrEqual(cols)
    }
  })
})
