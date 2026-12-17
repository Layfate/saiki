import { describe, expect, it } from 'vitest'
import { hexToOklch } from '../../src/core/color-space'
import { apcaContrast, contrast, labelColor, wcagRatio } from '../../src/core/contrast'
import { exportColors } from '../../src/core/export'
import { info } from '../../src/core/info'
import { nearest } from '../../src/core/nearest'
import { palette, PALETTE_SCHEMES } from '../../src/core/palette'
import { scale, SCALE_STEPS, scaleAnchor } from '../../src/core/scale'
import { builtinCollections, css, jp } from '../../src/data'

const HEX = /^#[\dA-F]{6}$/

describe('contrast', () => {
  it('wCAG extremes', () => {
    expect(wcagRatio('#000', '#fff')).toBeCloseTo(21, 5)
    expect(wcagRatio('#777', '#777')).toBe(1)
  })

  it('aPCA reference values (APCA-W3 0.1.9)', () => {
    expect(apcaContrast('#000000', '#FFFFFF')).toBeCloseTo(106.04, 2)
    expect(apcaContrast('#FFFFFF', '#000000')).toBeCloseTo(-107.88, 2)
    expect(apcaContrast('#888888', '#FFFFFF')).toBeCloseTo(63.06, 1)
    expect(apcaContrast('#FFFFFF', '#888888')).toBeCloseTo(-68.54, 1)
    expect(apcaContrast('#123456', '#123456')).toBe(0)
  })

  it('flags', () => {
    const c = contrast('#fff', '#3a7bd5')
    expect(c).toMatchObject({ aa: false, aaLarge: true, aaa: false })
    expect(c.wcag).toBeCloseTo(4.22, 2)
    expect(c.apca).toBeLessThan(0)
    expect(contrast('#000', '#fff')).toMatchObject({
      aa: true,
      aaa: true,
      aaLarge: true,
      aaaLarge: true,
    })
  })

  it('label color picks the more readable of black/white', () => {
    expect(labelColor('#FFFF00')).toBe('#000000')
    expect(labelColor('#000080')).toBe('#FFFFFF')
  })
})

describe('nearest', () => {
  it('finds an exact match at ΔE 0', () => {
    const [m] = nearest('#DC9FB4', {
      collections: [jp],
      k: 1,
    })
    expect(m?.color.id).toBe('jp/nadeshiko')
    expect(m?.deltaE).toBe(0)
  })

  it('returns k matches sorted by ΔE', () => {
    const r = nearest('#3a7bd5', { collections: builtinCollections, k: 8 })
    expect(r).toHaveLength(8)
    const d = r.map(m => m.deltaE)
    expect([...d].sort((a, b) => a - b)).toEqual(d)
  })

  it('handles k = 0 and empty collections', () => {
    expect(nearest('#fff', {
      collections: [css],
      k: 0,
    })).toEqual([])
    expect(nearest('#fff', { collections: [] })).toEqual([])
  })

  it('agrees with a full ΔE2000 scan, even for k = 1', () => {
    // OKLab alone ranks Sumi first here; ΔE2000 puts it fifth.
    expect(nearest('#28151e', { collections: builtinCollections, k: 1 })[0]?.color.id).toBe('xkcd/very-dark-brown')
    for (let i = 1; i <= 150; i++) {
      const hex = `#${(Math.imul(i, 2654435761) >>> 8).toString(16).padStart(6, '0')}`
      const all = nearest(hex, { collections: builtinCollections, k: 2000 }).map(m => m.deltaE)
      for (const k of [1, 5, 10])
        expect(nearest(hex, { collections: builtinCollections, k }).map(m => m.deltaE), `${hex} k=${k}`).toEqual(all.slice(0, k))
    }
  })

  it('is fast (< 2 ms per query)', () => {
    const t = performance.now()
    for (let i = 0; i < 300; i++)
      nearest(`#${((i * 2654435761) >>> 8 & 0xFFFFFF).toString(16).padStart(6, '0')}`, { collections: builtinCollections })
    expect((performance.now() - t) / 300).toBeLessThan(2)
  })
})

describe('palette', () => {
  const hueDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

  it.each(PALETTE_SCHEMES)('%s stays in sRGB and keeps the input', (scheme) => {
    const p = palette('#3a7bd5', scheme)
    expect(p.length).toBeGreaterThanOrEqual(2)
    for (const e of p)
      expect(e.hex).toMatch(HEX)
    expect(p.map(e => e.hex)).toContain('#3A7BD5')
  })

  it('rotates hue as asked', () => {
    const base = hexToOklch('#3a7bd5').h!
    const [, a, b] = palette('#3a7bd5', 'triadic')
    expect(hueDiff(hexToOklch(a!.hex).h!, base + 120)).toBeLessThan(6)
    expect(hueDiff(hexToOklch(b!.hex).h!, base + 240)).toBeLessThan(6)
  })

  it('mono is ordered dark → light', () => {
    const ls = palette('#3a7bd5', 'mono').map(e => hexToOklch(e.hex).l)
    expect([...ls].sort((a, b) => a - b)).toEqual(ls)
  })

  it('snaps to named colors', () => {
    const p = palette('#3a7bd5', 'complementary', {
      snap: true,
      collections: [css],
    })
    for (const e of p) {
      expect(e.named?.collection).toBe('css')
      expect(e.hex).toBe(e.named?.hex)
    }
  })

  it('works for grays', () => {
    for (const s of PALETTE_SCHEMES) {
      for (const e of palette('#808080', s))
        expect(e.hex).toMatch(HEX)
    }
  })
})

describe('scale', () => {
  it.each([
    '#3a7bd5',
    '#DC9FB4',
    '#FF0000',
    '#808080',
    '#0B1013',
    '#FEDFE1',
    '#FFFF00',
  ])('%s: 11 monotonic steps containing the input', (hex) => {
    const s = scale(hex)
    expect(Object.keys(s).map(Number)).toEqual([...SCALE_STEPS])
    const ls = SCALE_STEPS.map(k => hexToOklch(s[k]).l)
    for (let i = 1; i < ls.length; i++)
      expect(ls[i]!, `step ${SCALE_STEPS[i]}`).toBeLessThan(ls[i - 1]! + 1e-3)
    expect(s[scaleAnchor(hex)]).toBe(hex.toUpperCase())
    for (const k of SCALE_STEPS)
      expect(s[k]).toMatch(HEX)
  })
})

describe('info', () => {
  it('has formats, contrast and ramps', () => {
    const i = info('#3a7bd5')
    expect(i.hex).toBe('#3A7BD5')
    expect(i.formats.oklch).toBe('oklch(0.5862 0.1533 257.23)')
    expect(i.tints).toHaveLength(4)
    expect(i.shades).toHaveLength(4)
    expect(hexToOklch(i.tints[3]!).l).toBeGreaterThan(hexToOklch(i.tints[0]!).l)
  })
})

describe('exportColors', () => {
  const entries = [
    { name: 'Sakura', value: '#FEDFE1' },
    { name: 'Ruri-iro', value: '#005CAF' },
    { name: 'sakura', value: '#000000' },
    { name: '500', value: '#111111' },
  ]

  it('tailwind v4 @theme block', () => {
    expect(exportColors(entries, 'tailwind')).toBe(
      '@theme {\n  --color-sakura: #FEDFE1;\n  --color-ruri-iro: #005CAF;\n  --color-sakura-2: #000000;\n  --color-c-500: #111111;\n}\n',
    )
  })

  it('css, scss, json', () => {
    expect(exportColors(entries.slice(0, 1), 'css')).toBe(':root {\n  --sakura: #FEDFE1;\n}\n')
    expect(exportColors(entries.slice(0, 1), 'scss')).toBe('$sakura: #FEDFE1;\n')
    expect(JSON.parse(exportColors(entries, 'json'))).toEqual({
      'sakura': '#FEDFE1',
      'ruri-iro': '#005CAF',
      'sakura-2': '#000000',
      'c-500': '#111111',
    })
  })

  it('never repeats a name, even when a suffix collides with a real one', () => {
    const out = JSON.parse(exportColors([
      { name: 'a', value: '#111111' },
      { name: 'a', value: '#222222' },
      { name: 'a-2', value: '#333333' },
      { name: 'a', value: '#444444' },
    ], 'json'))
    expect(out).toEqual({
      'a': '#111111',
      'a-2': '#222222',
      'a-2-2': '#333333',
      'a-3': '#444444',
    })
  })

  it('w3c design tokens', () => {
    const out = JSON.parse(exportColors([
      { name: 'Sakura', value: 'rgb(254 223 225)', hex: '#FEDFE1' },
      { name: 'Cherry blossom', value: 'oklch(0.7 0.1 200)' },
    ], 'tokens'))
    expect(out.color.sakura).toEqual({
      $type: 'color',
      $value: {
        colorSpace: 'srgb',
        components: [0.9961, 0.8745, 0.8824],
        hex: '#fedfe1',
      },
    })
    expect(out.color['cherry-blossom'].$description).toBe('Cherry blossom')
    expect(out.color['cherry-blossom'].$value.hex).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('gimp palette', () => {
    expect(exportColors(entries.slice(0, 2), 'gpl', { title: 'Mine' })).toBe(
      'GIMP Palette\nName: Mine\nColumns: 0\n#\n254 223 225\tSakura\n  0  92 175\tRuri-iro\n',
    )
    expect(exportColors(entries.slice(0, 1), 'gpl')).toContain('Name: saiki\n')
    expect(() => exportColors([
      { name: 'x', value: 'nope' },
    ], 'gpl')).toThrow(/not a valid color/)
  })
})
