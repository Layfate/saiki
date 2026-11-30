import { describe, expect, it } from 'vitest'
import { hexToOklch } from '../../src/core/color-space'
import { apcaContrast, wcagRatio } from '../../src/core/contrast'
import { cvdConflicts, simulateCvd } from '../../src/core/cvd'
import { extractPalette } from '../../src/core/extract'
import { fixContrast, parseContrastTarget, passingNamed } from '../../src/core/fix'
import { gradient, mix } from '../../src/core/mix'
import { find } from '../../src/core/search'
import { builtinCollections, jp } from '../../src/data'

describe('jp English glosses', () => {
  it('every Japanese color has one', () => {
    expect(jp.colors.filter(c => !c.en)).toEqual([])
  })

  it('english queries find Japanese colors', () => {
    expect(find('cherry blossom', { collections: builtinCollections })[0]!.id).toBe('jp/sakura')
    expect(find('lapis lazuli', { collections: builtinCollections })[0]!.id).toBe('jp/ruri')
  })

  it('exact English names still prefer English-named collections', () => {
    expect(find('violet', { collections: builtinCollections })[0]!.id).toBe('css/violet')
  })
})

describe('parseContrastTarget', () => {
  it('reads levels, ratios and APCA', () => {
    expect(parseContrastTarget('aa')).toEqual({ metric: 'wcag', min: 4.5 })
    expect(parseContrastTarget('AAA')).toEqual({ metric: 'wcag', min: 7 })
    expect(parseContrastTarget('aa-large')).toEqual({ metric: 'wcag', min: 3 })
    expect(parseContrastTarget('4.5:1')).toEqual({ metric: 'wcag', min: 4.5 })
    expect(parseContrastTarget('Lc 60')).toEqual({ metric: 'apca', min: 60 })
  })

  it('rejects nonsense', () => {
    for (const s of ['', 'a', '0.5', '22', 'lc0', 'lc200'])
      expect(parseContrastTarget(s)).toBeNull()
  })
})

describe('fixContrast', () => {
  const aa = { metric: 'wcag', min: 4.5 } as const

  it('returns the input unchanged when it already passes', () => {
    expect(fixContrast('#000000', '#FFFFFF', aa)).toEqual({ hex: '#000000', direction: 'none', deltaE: 0 })
  })

  it('finds a passing color with the same hue, just past the threshold', () => {
    const fix = fixContrast('#8A8A8A', '#FFFFFF', aa)!
    expect(fix.direction).toBe('darker')
    const ratio = wcagRatio(fix.hex, '#FFFFFF')
    expect(ratio).toBeGreaterThanOrEqual(4.5)
    expect(ratio).toBeLessThan(4.7)
  })

  it('keeps the hue of a chromatic color', () => {
    const fix = fixContrast('#3A7BD5', '#FFFFFF', { metric: 'wcag', min: 7 })!
    expect(wcagRatio(fix.hex, '#FFFFFF')).toBeGreaterThanOrEqual(7)
    expect(Math.abs(hexToOklch(fix.hex).h! - hexToOklch('#3A7BD5').h!)).toBeLessThan(3)
  })

  it('can adjust the background (APCA is not symmetric)', () => {
    const t = { metric: 'apca', min: 75 } as const
    const fix = fixContrast('#3A7BD5', '#FFFFFF', t, 'bg')!
    expect(Math.abs(apcaContrast('#FFFFFF', fix.hex))).toBeGreaterThanOrEqual(75)
  })

  it('returns null when no lightness works', () => {
    expect(fixContrast('#777777', '#888888', { metric: 'wcag', min: 21 })).toBeNull()
  })

  it('suggests distinct named colors that pass', () => {
    const named = passingNamed('#8A8A8A', '#FFFFFF', aa, { collections: builtinCollections, k: 3 })
    expect(named).toHaveLength(3)
    expect(new Set(named.map(m => m.color.hex)).size).toBe(3)
    for (const m of named)
      expect(wcagRatio(m.color.hex, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })
})

describe('mix', () => {
  it('returns the endpoints at 0 and 1', () => {
    expect(mix('#005CAF', '#FEDFE1', 0)).toBe('#005CAF')
    expect(mix('#005CAF', '#FEDFE1', 1)).toBe('#FEDFE1')
  })

  it('mixes black and white to a mid-lightness gray', () => {
    const m = mix('#000000', '#FFFFFF')
    expect(hexToOklch(m).l).toBeCloseTo(0.5, 2)
  })

  it('oKLCH borrows the hue of the chromatic end for grays', () => {
    for (const h of gradient('#FFFFFF', '#FF0000', 5, 'oklch').slice(1, -1))
      expect(Math.abs(hexToOklch(h).h! - hexToOklch('#FF0000').h!)).toBeLessThan(6)
  })

  it('gradient includes both ends', () => {
    const g = gradient('red', 'blue', 4)
    expect(g).toHaveLength(4)
    expect(g[0]).toBe('#FF0000')
    expect(g[3]).toBe('#0000FF')
  })

  it('rejects bad input', () => {
    expect(() => mix('#000', '#fff', 2)).toThrow(RangeError)
    expect(() => gradient('#000', '#fff', 1)).toThrow(RangeError)
  })
})

describe('cvd', () => {
  it('leaves black, white and grays alone', () => {
    for (const t of [
      'protanopia',
      'deuteranopia',
      'tritanopia',
      'achromatopsia',
    ] as const) {
      expect(simulateCvd('#000000', t)).toBe('#000000')
      expect(simulateCvd('#FFFFFF', t)).toBe('#FFFFFF')
      expect(simulateCvd('#808080', t)).toBe('#808080')
    }
  })

  it('severity 0 is normal vision', () => {
    expect(simulateCvd('#3A7BD5', 'deuteranopia', 0)).toBe('#3A7BD5')
  })

  it('flags red/green for protanopia, not black/white', () => {
    expect(cvdConflicts(['#FF0000', '#008000']).some(c => c.type === 'protanopia')).toBe(true)
    expect(cvdConflicts(['#000000', '#FFFFFF'])).toEqual([])
  })
})

describe('extractPalette', () => {
  function pixels(spec: [number, number, number, number, number][]): Uint8Array {
    const total = spec.reduce((n, s) => n + s[4], 0)
    const out = new Uint8Array(total * 4)
    let i = 0
    for (const [r, g, b, a, count] of spec) {
      for (let k = 0; k < count; k++, i += 4)
        out.set([r, g, b, a], i)
    }
    return out
  }

  it('recovers exact colors and shares', () => {
    const p = extractPalette(pixels([
      [0, 92, 175, 255, 500],
      [254, 223, 225, 255, 300],
      [255, 255, 255, 255, 200],
    ]), { count: 3 })
    expect(p).toEqual([
      { hex: '#005CAF', share: 0.5 },
      { hex: '#FEDFE1', share: 0.3 },
      { hex: '#FFFFFF', share: 0.2 },
    ])
  })

  it('ignores transparent pixels and returns fewer colors than asked when the image has fewer', () => {
    const p = extractPalette(pixels([
      [255, 0, 0, 255, 10],
      [0, 0, 255, 0, 90],
    ]), { count: 5 })
    expect(p).toEqual([
      { hex: '#FF0000', share: 1 },
    ])
  })

  it('is deterministic', () => {
    const data = new Uint8Array(4 * 5000).map((_, i) => (i % 4 === 3
      ? 255
      : (i * 7919) % 256))
    expect(extractPalette(data, { count: 6 })).toEqual(extractPalette(data, { count: 6 }))
  })

  it('returns [] for a fully transparent image', () => {
    expect(extractPalette(new Uint8Array(16))).toEqual([])
  })
})
