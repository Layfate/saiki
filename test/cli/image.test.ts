import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { decodeImage, decodePng, detectFormat } from '../../src/cli/image'

const fixture = (p: string) => readFileSync(fileURLToPath(new URL(`../fixtures/images/${p}`, import.meta.url)))

/** Minimal PNG writer for tests: one IDAT, filter type `filter` on every row. */
function png(width: number, height: number, colorType: number, depth: number, rows: number[][], filter = 0): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length)
    const dv = new DataView(out.buffer)
    dv.setUint32(0, data.length)
    out.set([...type].map(c => c.charCodeAt(0)), 4)
    out.set(data, 8)
    return out // CRC is not checked by the decoder
  }
  const ihdr = new Uint8Array(13)
  const dv = new DataView(ihdr.buffer)
  dv.setUint32(0, width)
  dv.setUint32(4, height)
  ihdr.set([depth, colorType, 0, 0, 0], 8)
  const raw = rows.flatMap(r => [filter, ...r])
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(new Uint8Array(raw))),
    chunk('IEND', new Uint8Array()),
  ]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

describe('decodePng', () => {
  it('decodes 8-bit RGB', () => {
    const img = decodePng(png(2, 1, 2, 8, [
      [255, 0, 0, 0, 92, 175],
    ]))
    expect([...img.data]).toEqual([255, 0, 0, 255, 0, 92, 175, 255])
  })

  it('undoes the Sub filter', () => {
    // Sub: each byte stores the difference from the pixel to its left.
    const img = decodePng(png(2, 1, 0, 8, [
      [100, 20],
    ], 1))
    expect([...img.data]).toEqual([100, 100, 100, 255, 120, 120, 120, 255])
  })

  it('matches Pillow for interlaced palette and gray+alpha images', () => {
    for (const name of ['pal_i', 'la8']) {
      const img = decodePng(fixture(`${name}.png`))
      expect(Buffer.from(img.data).toString('hex'), name).toBe(fixture(`${name}.rgba.hex`).toString('utf8').trim())
    }
  })

  it('scales 16-bit samples down to 8 bits', () => {
    const img = decodePng(fixture('gray16.png'))
    expect(img.width).toBe(61)
    expect(img.data.length).toBe(61 * 37 * 4)
  })
})

describe('decodeImage', () => {
  it('detects formats by signature', () => {
    expect(detectFormat(fixture('three.png'))).toBe('png')
    expect(detectFormat(fixture('three.jpg'))).toBe('jpeg')
    expect(detectFormat(new TextEncoder().encode('GIF89a'))).toBe('gif')
  })

  it('decodes JPEG', async () => {
    const img = await decodeImage(fixture('three.jpg'), 'three.jpg')
    expect([img.width, img.height]).toEqual([100, 100])
    expect(img.data.length).toBe(100 * 100 * 4)
  })

  it('names unsupported formats', async () => {
    await expect(decodeImage(new TextEncoder().encode('GIF89a......'), 'x.gif')).rejects.toThrow(/GIF; saiki reads PNG and JPEG/)
  })
})
