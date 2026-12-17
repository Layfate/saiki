import { describe, expect, it } from 'vitest'
import { kanaToRomaji } from '../../src/core/kana'
import { normalizeCollection } from '../../src/core/normalize'
import { find, suggest } from '../../src/core/search'
import { builtinCollections, jp } from '../../src/data'
import { suggest as suggestDefault } from '../../src/index'

const all = { collections: builtinCollections }
const ids = (q: string, limit = 10) => find(q, { ...all, limit }).map(c => c.id)

describe('kanaToRomaji', () => {
  it.each([
    ['さくら', 'sakura'],
    ['サクラ', 'sakura'],
    ['ｻｸﾗ', 'sakura'],
    ['ｶﾞ', 'ga'],
    ['しんばし', 'shinbashi'],
    ['ぐんじょう', 'gunjou'],
    ['いっこんぞめ', 'ikkonzome'],
    ['まっちゃ', 'matcha'],
    ['ビロード', 'biroodo'],
    ['ヴェール', 'veeru'],
    ['ファ', 'fa'],
    ['つづ', 'tsuzu'],
    ['さk', 'sak'],
  ])('%s → %s', (kana, romaji) => {
    expect(kanaToRomaji(kana)).toBe(romaji)
  })
})

describe('kana search', () => {
  it.each([
    ['さくら', '桜'],
    ['サクラ', '桜'],
    ['るり', '瑠璃'],
    ['こうばい', '紅梅'],
    // The data mixes romanization styles: Gunjyo, Cyohsyun, Syojyohi, Taisya, Ohni.
    ['ぐんじょう', '群青'],
    ['ちょうしゅん', '長春'],
    ['しょうじょうひ', '猩猩緋'],
    ['たいしゃ', '代赭'],
    ['おうに', '黄丹'],
    ['いっこんぞめ', '一斥染'],
    ['りきゅうねずみ', '利休鼠'],
    ['はなあさぎ', '花浅葱'],
    ['ビロード', 'ビロード'],
    ['びろうど', 'ビロード'],
  ])('%s finds %s first', (q, name) => {
    expect(find(q, all)[0]?.name).toBe(name)
  })

  it('matches prefixes and whole syllables only', () => {
    expect(ids('さくら')).toEqual(['jp/sakura', 'jp/sakuranezumi'])
    expect(ids('あさぎ')).toContain('jp/hanaasagi')
    const usu = ids('うす', 100)
    expect(usu).toContain('jp/usubeni')
    expect(usu).not.toContain('jp/susutake')
  })

  it('does not search English names', () => {
    expect(ids('かき', 100).every(id => id.startsWith('jp/'))).toBe(true)
  })

  it('finds custom colors with a kana name by kana or romaji', () => {
    const { collection } = normalizeCollection('my', 'My', [
      { name: 'ゆうやけ', hex: '#FF8800' },
    ], 'my.json')
    for (const q of ['ゆうやけ', 'ユウヤケ', 'yuuyake', 'yuyake']) {
      expect(find(q, {
        collections: [collection],
      }), q).toHaveLength(1)
    }
  })

  it('accepts standard romaji for names spelled in another style', () => {
    expect(ids('gunjo')[0]).toBe('jp/gunjyo')
    expect(ids('choshun')[0]).toBe('jp/cyohsyun')
    expect(ids('cyan')[0]).toBe('css/cyan')
    expect(ids('cha', 2000)).not.toContain('css/cyan')
  })
})

describe('suggest', () => {
  const top = (q: string) => suggest(q, all).map(c => c.id)

  it.each([
    ['sakurra', 'jp/sakura'],
    ['cherri blossom', 'jp/sakura'],
    ['blossom chery', 'jp/sakura'],
    ['whiet', 'css/white'],
    ['rebecapurpel', 'css/rebeccapurple'],
    ['さくろ', 'jp/sakura'],
  ])('%s suggests %s', (q, id) => {
    expect(top(q)).toContain(id)
  })

  it('puts the closest first and respects limit', () => {
    expect(top('sakurra')[0]).toBe('jp/sakura')
    expect(suggest('whiet', { ...all, limit: 1 })).toHaveLength(1)
    expect(top('whiet').length).toBeLessThanOrEqual(5)
  })

  it('returns nothing for nonsense, very short or kanji queries', () => {
    for (const q of ['zzzzqqq', 'xq', '', '龍龍'])
      expect(top(q), q).toEqual([])
  })

  it('leaves find() strict', () => {
    expect(find('sakurra', all)).toEqual([])
  })

  it('library entry defaults to the bundled collections', () => {
    expect(suggestDefault('sakurra')[0]?.id).toBe('jp/sakura')
    expect(suggestDefault('whiet', {
      collections: [jp],
    }).every(c => c.collection === 'jp')).toBe(true)
  })
})
