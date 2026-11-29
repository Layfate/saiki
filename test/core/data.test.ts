import { describe, expect, it } from 'vitest'
import { hexToOklab } from '../../src/core/color-space'
import { hueFamily, normalizeCollection } from '../../src/core/normalize'
import { builtinCollections } from '../../src/data'

describe('bundled data', () => {
  it('has the expected collections and sizes', () => {
    expect(builtinCollections.map(c => [c.id, c.colors.length])).toEqual([
      ['jp', 250],
      ['css', 148],
      ['xkcd', 949],
    ])
  })

  it('has well-formed, unique entries with accurate OKLab', () => {
    const ids = new Set<string>()
    for (const c of builtinCollections) {
      for (const color of c.colors) {
        expect(color.hex).toMatch(/^#[\dA-F]{6}$/)
        expect(color.name.length).toBeGreaterThan(0)
        expect(color.id.startsWith(`${c.id}/`)).toBe(true)
        expect(color.id).toMatch(/^[a-z0-9]+\/[a-z0-9-]+$/)
        expect(ids.has(color.id), color.id).toBe(false)
        ids.add(color.id)
        const [l, a, b] = hexToOklab(color.hex)
        expect(Math.abs(color.oklab[0] - l) + Math.abs(color.oklab[1] - a) + Math.abs(color.oklab[2] - b)).toBeLessThan(5e-4)
        expect(color.tags?.[0]).toBe(hueFamily(color.oklab))
      }
    }
  })

  it('cleans romanized readings', () => {
    const jp = builtinCollections[0]!
    expect(jp.colors.find(c => c.name === '撫子')?.romanized).toBe('Nadeshiko')
    expect(jp.colors.filter(c => c.romanized === 'Tonocha').map(c => c.id)).toEqual(['jp/tonocha', 'jp/tonocha-2'])
  })
})

describe('normalizeCollection', () => {
  it('reports friendly, located errors and skips bad entries', () => {
    const { collection, errors } = normalizeCollection('brand', 'Brand', [
      { name: 'Ocean', hex: '#0077be' },
      { name: 'Bad', hex: '#GGG' },
      { hex: '#fff' },
      'nope',
      {
        name: 'Sunset',
        hex: 'oklch(0.7 0.15 50)',
        tags: ['warm'],
      },
      { name: 'Tagged', hex: '#000', tags: 'x' },
    ], 'brand.json')
    expect(collection.colors.map(c => c.id)).toEqual(['brand/ocean', 'brand/sunset', 'brand/tagged'])
    expect(collection.colors[0]!.hex).toBe('#0077BE')
    expect(collection.colors[1]!.tags).toContain('warm')
    expect(errors).toEqual([
      'brand.json: colors[1] ("Bad"): "#GGG" is not a valid color',
      'brand.json: colors[2] is missing a "name"',
      'brand.json: colors[3] must be an object like { "name": "Ocean", "hex": "#0077BE" }',
      'brand.json: colors[5] ("Tagged"): "tags" must be an array of strings',
    ])
  })

  it('rejects non-arrays and bad ids', () => {
    expect(normalizeCollection('x', 'X', {}).errors).toEqual(['x: expected an array of colors'])
    expect(normalizeCollection('Bad Id', 'X', []).errors[0]).toMatch(/must be lowercase/)
  })
})
