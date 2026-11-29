import { describe, expect, it } from 'vitest'
import { deltaE2000, hexToRgb, lab65 } from '../../src/core/color-space'
import { format, formatAll } from '../../src/core/format'
import { isColorLiteral, parse, toHexColor } from '../../src/core/parse'
import { COLOR_FORMATS } from '../../src/types'

function channels(hex: string) {
  const { r, g, b } = hexToRgb(hex)
  return [r, g, b].map(v => Math.round(v * 255))
}

// Deterministic pseudo-random sample across the sRGB cube.
const samples = Array.from({ length: 400 }, (_, i) => `#${((i * 2654435761) >>> 8 & 0xFFFFFF).toString(16).padStart(6, '0').toUpperCase()}`)
  .concat([
    '#000000',
    '#FFFFFF',
    '#FF0000',
    '#00FF00',
    '#0000FF',
    '#808080',
    '#3A7BD5',
    '#DC9FB4',
    '#010101',
    '#FEFEFE',
  ])

describe('parse', () => {
  it.each([
    ['#3a7bd5', '#3A7BD5'],
    ['3a7bd5', '#3A7BD5'],
    ['#abc', '#AABBCC'],
    ['#abcd', '#AABBCC'],
    ['#3a7bd580', '#3A7BD5'],
    ['rgb(58 123 213)', '#3A7BD5'],
    ['rgb(58, 123, 213)', '#3A7BD5'],
    ['rgba(58, 123, 213, 0.5)', '#3A7BD5'],
    ['hsl(214.8 64.9% 53.1%)', '#3A7BD5'],
    ['HSL(0 100% 50%)', '#FF0000'],
    ['hwb(0 0% 0%)', '#FF0000'],
    ['oklch(0.628 0.258 29.23)', '#FF0000'],
    ['oklab(1 0 0)', '#FFFFFF'],
    ['lab(0 0 0)', '#000000'],
    ['color(srgb 1 0 0)', '#FF0000'],
    ['cmyk(0% 100% 100% 0%)', '#FF0000'],
    ['cmyk(0, 0, 0, 1)', '#000000'],
    ['  #fff  ', '#FFFFFF'],
  ])('%s → %s', (input, hex) => {
    expect(parse(input)).toBe(hex)
  })

  it('rejects non-colors', () => {
    for (const s of [
      '',
      'sakura',
      '#ggg',
      '#12345',
      'rgb(',
      'hello world',
    ])
      expect(parse(s)).toBeNull()
  })

  it('maps out-of-gamut colors into sRGB', () => {
    const hex = parse('oklch(0.7 0.4 150)')
    expect(hex).toMatch(/^#[\dA-F]{6}$/)
  })

  it('only takes CSS names when asked', () => {
    expect(parse('rebeccapurple')).toBeNull()
    expect(parse('rebeccapurple', { cssNames: true })).toBe('#663399')
  })

  it('keeps letter-only words searchable with bareHex: "digits"', () => {
    expect(parse('facade', { bareHex: 'digits' })).toBeNull()
    expect(parse('bead', { bareHex: 'digits' })).toBeNull()
    expect(parse('3a7bd5', { bareHex: 'digits' })).toBe('#3A7BD5')
    expect(isColorLiteral('facade')).toBe(false)
    expect(isColorLiteral('#facade')).toBe(true)
  })

  it('toHexColor throws a readable error', () => {
    expect(toHexColor('#fff')).toBe('#FFFFFF')
    expect(() => toHexColor('nope')).toThrow(/"nope" is not a valid color/)
  })
})

describe('format', () => {
  it('formats #3A7BD5 in every format', () => {
    expect(formatAll('#3a7bd5')).toEqual({
      hex: '#3A7BD5',
      rgb: 'rgb(58 123 213)',
      hsl: 'hsl(214.8 64.9% 53.1%)',
      hwb: 'hwb(214.8 22.7% 16.5%)',
      lab: 'lab(50.89 2.6 -53.35)',
      oklch: 'oklch(0.5862 0.1533 257.23)',
      cmyk: 'cmyk(72.8% 42.3% 0% 16.5%)',
    })
  })

  it('handles achromatic colors without NaN', () => {
    for (const f of COLOR_FORMATS) {
      expect(format('#808080', f)).not.toMatch(/NaN|-0\b/)
      expect(format('#000000', f)).not.toMatch(/NaN/)
      expect(format('#FFFFFF', f)).not.toMatch(/NaN/)
    }
    expect(format('#808080', 'oklch')).toMatch(/ 0 0\)$/)
  })

  it.each(COLOR_FORMATS)('round-trips through parse within one 8-bit step: %s', (f) => {
    let exact = 0
    for (const hex of samples) {
      const back = parse(format(hex, f))
      expect(back, `${hex} → ${format(hex, f)}`).not.toBeNull()
      const a = channels(hex)
      const b = channels(back!)
      for (let i = 0; i < 3; i++)
        expect(Math.abs(a[i]! - b[i]!), `${hex} → ${format(hex, f)} → ${back}`).toBeLessThanOrEqual(1)
      if (back === hex)
        exact++
    }
    // Most colors should come back bit-exact.
    expect(exact / samples.length).toBeGreaterThan(f === 'cmyk' || f === 'hsl' || f === 'hwb'
      ? 0.8
      : 0.95)
  })
})

describe('δE2000 (Sharma, Wu & Dalal 2005 reference pairs)', () => {
  const pairs: [number, number, number, number, number, number, number][] = [
    [
      50,
      2.6772,
      -79.7751,
      50,
      0,
      -82.7485,
      2.0425,
    ],
    [
      50,
      3.1571,
      -77.2803,
      50,
      0,
      -82.7485,
      2.8615,
    ],
    [
      50,
      2.8361,
      -74.02,
      50,
      0,
      -82.7485,
      3.4412,
    ],
    [
      50,
      -1.3802,
      -84.2814,
      50,
      0,
      -82.7485,
      1.0,
    ],
    [
      50,
      -1.1848,
      -84.8006,
      50,
      0,
      -82.7485,
      1.0,
    ],
    [
      50,
      -0.9009,
      -85.5211,
      50,
      0,
      -82.7485,
      1.0,
    ],
    [50, 0, 0, 50, -1, 2, 2.3669],
    [50, -1, 2, 50, 0, 0, 2.3669],
    [
      50,
      2.49,
      -0.001,
      50,
      -2.49,
      0.0009,
      7.1792,
    ],
    [
      50,
      2.49,
      -0.001,
      50,
      -2.49,
      0.001,
      7.1792,
    ],
    [
      50,
      2.49,
      -0.001,
      50,
      -2.49,
      0.0011,
      7.2195,
    ],
    [
      50,
      2.49,
      -0.001,
      50,
      -2.49,
      0.0012,
      7.2195,
    ],
    [
      50,
      -0.001,
      2.49,
      50,
      0.0009,
      -2.49,
      4.8045,
    ],
    [
      50,
      -0.001,
      2.49,
      50,
      0.001,
      -2.49,
      4.8045,
    ],
    [
      50,
      -0.001,
      2.49,
      50,
      0.0011,
      -2.49,
      4.7461,
    ],
    [50, 2.5, 0, 50, 0, -2.5, 4.3065],
    [50, 2.5, 0, 73, 25, -18, 27.1492],
    [50, 2.5, 0, 61, -5, 29, 22.8977],
    [50, 2.5, 0, 56, -27, -3, 31.903],
    [50, 2.5, 0, 58, 24, 15, 19.4535],
    [50, 2.5, 0, 50, 3.1736, 0.5854, 1.0],
    [50, 2.5, 0, 50, 3.2972, 0, 1.0],
    [50, 2.5, 0, 50, 1.8634, 0.5757, 1.0],
    [50, 2.5, 0, 50, 3.2592, 0.335, 1.0],
    [
      60.2574,
      -34.0099,
      36.2677,
      60.4626,
      -34.1751,
      39.4387,
      1.2644,
    ],
    [
      63.0109,
      -31.0961,
      -5.8663,
      62.8187,
      -29.7946,
      -4.0864,
      1.263,
    ],
    [
      61.2901,
      3.7196,
      -5.3901,
      61.4292,
      2.248,
      -4.962,
      1.8731,
    ],
    [
      35.0831,
      -44.1164,
      3.7933,
      35.0232,
      -40.0716,
      1.5901,
      1.8645,
    ],
    [
      22.7233,
      20.0904,
      -46.694,
      23.0331,
      14.973,
      -42.5619,
      2.0373,
    ],
    [
      36.4612,
      47.858,
      18.3852,
      36.2715,
      50.5065,
      21.2231,
      1.4146,
    ],
    [
      90.8027,
      -2.0831,
      1.441,
      91.1528,
      -1.6435,
      0.0447,
      1.4441,
    ],
    [
      90.9257,
      -0.5406,
      -0.9208,
      88.6381,
      -0.8985,
      -0.7239,
      1.5381,
    ],
    [
      6.7747,
      -0.2908,
      -2.4247,
      5.8714,
      -0.0985,
      -2.2286,
      0.6377,
    ],
    [
      2.0776,
      0.0795,
      -1.135,
      0.9033,
      -0.0636,
      -0.5514,
      0.9082,
    ],
  ]
  it.each(pairs)('pair (%f, %f, %f) / (%f, %f, %f) → %f', (l1, a1, b1, l2, a2, b2, expected) => {
    const d = deltaE2000(lab65(l1, a1, b1), lab65(l2, a2, b2))
    expect(Math.abs(d - expected)).toBeLessThan(1e-4)
  })
})
