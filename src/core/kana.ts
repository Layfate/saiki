const HAN_OR_HANGUL_RE = /[\p{Script=Han}\p{Script=Hangul}]/u
const KANA_RE = /[\p{Script=Hiragana}\p{Script=Katakana}]/u

/** Hepburn romaji per hiragana; two-kana syllables win over single ones. */
const ROMAJI = new Map<string, string>()

function row(kana: string, romaji: string): void {
  const r = romaji.split(' ')
  kana.split(' ').forEach((k, i) => ROMAJI.set(k, r[i]!))
}

row('あ い う え お', 'a i u e o')
row('か き く け こ', 'ka ki ku ke ko')
row('が ぎ ぐ げ ご', 'ga gi gu ge go')
row('さ し す せ そ', 'sa shi su se so')
row('ざ じ ず ぜ ぞ', 'za ji zu ze zo')
row('た ち つ て と', 'ta chi tsu te to')
row('だ ぢ づ で ど', 'da ji zu de do')
row('な に ぬ ね の', 'na ni nu ne no')
row('は ひ ふ へ ほ', 'ha hi fu he ho')
row('ば び ぶ べ ぼ', 'ba bi bu be bo')
row('ぱ ぴ ぷ ぺ ぽ', 'pa pi pu pe po')
row('ま み む め も', 'ma mi mu me mo')
row('や ゆ よ', 'ya yu yo')
row('ら り る れ ろ', 'ra ri ru re ro')
row('わ ゐ ゑ を ん ゔ', 'wa i e o n vu')
row('ぁ ぃ ぅ ぇ ぉ ゃ ゅ ょ ゎ', 'a i u e o ya yu yo wa')
for (const [kana, c] of Object.entries({
  き: 'ky',
  ぎ: 'gy',
  に: 'ny',
  ひ: 'hy',
  び: 'by',
  ぴ: 'py',
  み: 'my',
  り: 'ry',
}))
  row(`${kana}ゃ ${kana}ゅ ${kana}ょ`, `${c}a ${c}u ${c}o`)
for (const [kana, c] of Object.entries({ し: 'sh', じ: 'j', ち: 'ch', ぢ: 'j' }))
  row(`${kana}ゃ ${kana}ゅ ${kana}ょ ${kana}ぇ`, `${c}a ${c}u ${c}o ${c}e`)
for (const [kana, c] of Object.entries({ ふ: 'f', ゔ: 'v' }))
  row(`${kana}ぁ ${kana}ぃ ${kana}ぇ ${kana}ぉ`, `${c}a ${c}i ${c}e ${c}o`)
row('うぃ うぇ うぉ てぃ でぃ とぅ どぅ でゅ', 'wi we wo ti di tu du dyu')

/** True for text written in kana, with no kanji or hangul (Latin letters are fine). */
export function isKana(s: string): boolean {
  return KANA_RE.test(s) && !HAN_OR_HANGUL_RE.test(s)
}

/** Fold katakana and half-width kana to hiragana, so `サクラ`, `ｻｸﾗ` and `さくら` compare equal. */
export function toHiragana(s: string): string {
  return s.normalize('NFKC').replace(/[\u30A1-\u30F4]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

/** Transliterate kana to Hepburn romaji (`ぐんじょう` → `gunjou`). Anything else is kept. */
export function kanaToRomaji(s: string): string {
  const kana = toHiragana(s)
  let out = ''
  let double = false
  for (let i = 0; i < kana.length; i++) {
    const ch = kana[i]!
    if (ch === 'っ') {
      double = true
      continue
    }
    if (ch === 'ー') {
      // A long vowel repeats the one before it.
      out += /[aeiou]$/.exec(out)?.[0] ?? ''
      continue
    }
    const pair = ROMAJI.get(kana.slice(i, i + 2))
    const r = pair ?? ROMAJI.get(ch) ?? ch
    if (pair)
      i++
    if (double && /^[b-df-hj-np-tv-z]/.test(r)) {
      out += r.startsWith('ch')
        ? 't'
        : r[0]
    }
    double = false
    out += r
  }
  return out
}
