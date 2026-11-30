import { describe, expect, it } from 'vitest'
import { find } from '../../src/core/search'
import { builtinCollections, css, jp, xkcd } from '../../src/data'
import { find as findDefault, nearest } from '../../src/index'

describe('find', () => {
  it('returns 紅梅 first for kobai, kōbai, kohbai and koubai', () => {
    for (const q of [
      'kobai',
      'kōbai',
      'kohbai',
      'koubai',
      'KOBAI',
    ])
      expect(find(q, { collections: builtinCollections })[0]?.name, q).toBe('紅梅')
  })

  it('matches kanji directly', () => {
    const r = find('桜', {
      collections: [jp],
    })
    expect(r[0]?.id).toBe('jp/sakura')
    expect(r.every(c => c.name.includes('桜'))).toBe(true)
  })

  it('ranks exact > prefix > word > subsequence', () => {
    const r = find('blue', {
      collections: [xkcd],
      limit: 50,
    })
    expect(r[0]?.id).toBe('xkcd/blue')
    const scores = r.map(c => c.score)
    expect([...scores].sort((a, b) => b - a)).toEqual(scores)
  })

  it('matches multi-word names at word boundaries', () => {
    const r = find('sky blue', {
      collections: [xkcd, css],
      limit: 5,
    })
    expect(r.map(c => c.id)).toContain('xkcd/sky-blue')
    expect(r.map(c => c.id)).toContain('css/skyblue')
  })

  it('tolerates one missing letter but not scattered ones', () => {
    expect(find('sakra', {
      collections: [jp],
    })[0]?.id).toBe('jp/sakura')
    expect(find('kobai', {
      collections: [jp],
    }).map(c => c.id)).toEqual(['jp/kohbai'])
  })

  it('does not fuzzy-match very short queries', () => {
    const ids = find('ao', { collections: builtinCollections, limit: Infinity }).map(c => c.id)
    expect(ids).toContain('jp/aotake')
    expect(ids).not.toContain('css/maroon')
    expect(ids).not.toContain('xkcd/mahogany')
  })

  it('breaks ties by collection order', () => {
    const r = find('pink', {
      collections: [css, xkcd],
    })
    expect(r[0]?.id).toBe('css/pink')
    expect(r[1]?.id).toBe('xkcd/pink')
  })

  it('searches hue-family tags with a lower weight than names', () => {
    const r = find('purple', {
      collections: [jp],
      limit: 100,
    })
    expect(r.length).toBeGreaterThan(5)
    expect(r.every(c => c.tags?.includes('purple') || /purple/i.test(`${c.romanized} ${c.en}`))).toBe(true)
  })

  it('returns everything in order for an empty query', () => {
    const r = find('', {
      collections: [css],
      limit: Infinity,
    })
    expect(r.map(c => c.id)).toEqual(css.colors.map(c => c.id))
  })

  it('respects limit', () => {
    expect(find('a', { collections: builtinCollections, limit: 3 })).toHaveLength(3)
  })

  it('library entry defaults to the bundled collections', () => {
    expect(findDefault('sakura')[0]?.id).toBe('jp/sakura')
    expect(nearest('#fff', { k: 1 })[0]?.deltaE).toBe(0)
  })
})
