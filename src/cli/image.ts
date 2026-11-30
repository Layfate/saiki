// Decode PNG (node:zlib) and JPEG (bundled jpeg-js) into RGBA pixels.
// Loaded lazily by `saiki from`, so it never costs the other commands start-up time.
import { inflateSync } from 'node:zlib'
import { CliError } from './errors'

export interface RgbaImage {
  width: number
  height: number
  /** RGBA, 8 bits per channel, row-major. */
  data: Uint8Array
}

/** Refuse images that would need more than this many pixels of memory. */
const MAX_PIXELS = 100_000_000

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10]

export function detectFormat(buf: Uint8Array): 'png' | 'jpeg' | 'gif' | 'webp' | 'unknown' {
  if (PNG_SIG.every((b, i) => buf[i] === b))
    return 'png'
  if (buf[0] === 0xFF && buf[1] === 0xD8)
    return 'jpeg'
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46)
    return 'gif'
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45)
    return 'webp'
  return 'unknown'
}

export async function decodeImage(buf: Uint8Array, label: string): Promise<RgbaImage> {
  const kind = detectFormat(buf)
  try {
    if (kind === 'png')
      return decodePng(buf)
    if (kind === 'jpeg') {
      const { default: decode } = await import('jpeg-js/lib/decoder.js')
      const img = decode(buf, {
        useTArray: true,
        formatAsRGBA: true,
        maxResolutionInMP: MAX_PIXELS / 1e6,
        maxMemoryUsageInMB: 1024,
      })
      return { width: img.width, height: img.height, data: img.data }
    }
  }
  catch (e) {
    if (e instanceof CliError)
      throw e
    throw new CliError(`${label}: could not decode the ${kind.toUpperCase()} image (${(e as Error).message})`)
  }
  const hint = kind === 'unknown'
    ? 'an unrecognized format'
    : `a ${kind.toUpperCase()}`
  throw new CliError(`${label} is ${hint}; saiki reads PNG and JPEG`)
}

function u32(b: Uint8Array, o: number): number {
  return ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc
    ? a
    : pb <= pc
      ? b
      : c
}

/** Undo PNG row filters in place for one (sub)image; returns the raw scanlines. */
function unfilter(src: Uint8Array, offset: number, h: number, bpp: number, rowBytes: number): { rows: Uint8Array, next: number } {
  const out = new Uint8Array(rowBytes * h)
  let p = offset
  for (let y = 0; y < h; y++) {
    const type = src[p++]
    const row = y * rowBytes
    const prev = row - rowBytes
    for (let x = 0; x < rowBytes; x++) {
      const raw = src[p++]!
      const a = x >= bpp
        ? out[row + x - bpp]!
        : 0
      const b = y > 0
        ? out[prev + x]!
        : 0
      const c = x >= bpp && y > 0
        ? out[prev + x - bpp]!
        : 0
      let v: number
      switch (type) {
        case 0: v = raw
          break
        case 1: v = raw + a
          break
        case 2: v = raw + b
          break
        case 3: v = raw + ((a + b) >> 1)
          break
        case 4: v = raw + paeth(a, b, c)
          break
        default: throw new Error(`bad filter type ${type}`)
      }
      out[row + x] = v & 255
    }
  }
  return { rows: out, next: p }
}

const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

/** Minimal PNG decoder: every color type and bit depth, plus Adam7 interlacing and tRNS. */
export function decodePng(buf: Uint8Array): RgbaImage {
  let p = 8
  let width = 0
  let height = 0
  let depth = 0
  let colorType = 0
  let interlace = 0
  let palette: Uint8Array | undefined
  let trns: Uint8Array | undefined
  const idat: Uint8Array[] = []
  while (p + 8 <= buf.length) {
    const len = u32(buf, p)
    const type = String.fromCharCode(buf[p + 4]!, buf[p + 5]!, buf[p + 6]!, buf[p + 7]!)
    const data = buf.subarray(p + 8, p + 8 + len)
    p += 12 + len
    if (type === 'IHDR') {
      width = u32(data, 0)
      height = u32(data, 4)
      depth = data[8]!
      colorType = data[9]!
      interlace = data[12]!
    }
    else if (type === 'PLTE') {
      palette = data
    }
    else if (type === 'tRNS') {
      trns = data
    }
    else if (type === 'IDAT') {
      idat.push(data)
    }
    else if (type === 'IEND') {
      break
    }
  }
  if (!width || !height)
    throw new Error('missing IHDR')
  if (width * height > MAX_PIXELS)
    throw new CliError(`the image is too large (${width}×${height}); saiki reads up to ${MAX_PIXELS / 1e6} megapixels`)
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[colorType]
  if (!channels)
    throw new Error(`unsupported color type ${colorType}`)
  if (colorType === 3 && !palette)
    throw new Error('palette image without PLTE')

  const total = idat.reduce((n, d) => n + d.length, 0)
  const joined = new Uint8Array(total)
  let o = 0
  for (const d of idat) {
    joined.set(d, o)
    o += d.length
  }
  const raw = inflateSync(joined)
  const bitsPerPixel = channels * depth
  const bpp = Math.max(1, bitsPerPixel >> 3)
  const out = new Uint8Array(width * height * 4)
  const maxVal = (1 << depth) - 1

  // Transparent color key for gray / RGB images.
  const key = trns && colorType === 0
    ? [(trns[0]! << 8) | trns[1]!]
    : trns && colorType === 2
      ? [(trns[0]! << 8) | trns[1]!, (trns[2]! << 8) | trns[3]!, (trns[4]! << 8) | trns[5]!]
      : undefined

  const sample = (rows: Uint8Array, rowStart: number, x: number, ch: number): number => {
    if (depth === 8)
      return rows[rowStart + x * channels + ch]!
    if (depth === 16) {
      const i = rowStart + (x * channels + ch) * 2
      return (rows[i]! << 8) | rows[i + 1]!
    }
    const bit = (x * channels + ch) * depth
    return (rows[rowStart + (bit >> 3)]! >> (8 - depth - (bit & 7))) & maxVal
  }
  const to8 = (v: number) => depth === 16
    ? v >> 8
    : depth === 8
      ? v
      : Math.round((v * 255) / maxVal)

  const writePixel = (rows: Uint8Array, rowStart: number, x: number, dest: number) => {
    let r: number
    let g: number
    let b: number
    let a = 255
    if (colorType === 3) {
      const i = sample(rows, rowStart, x, 0)
      r = palette![i * 3] ?? 0
      g = palette![i * 3 + 1] ?? 0
      b = palette![i * 3 + 2] ?? 0
      a = trns && i < trns.length
        ? trns[i]!
        : 255
    }
    else if (colorType === 0 || colorType === 4) {
      const v = sample(rows, rowStart, x, 0)
      r = g = b = to8(v)
      if (colorType === 4)
        a = to8(sample(rows, rowStart, x, 1))
      else if (key && v === key[0])
        a = 0
    }
    else {
      const vr = sample(rows, rowStart, x, 0)
      const vg = sample(rows, rowStart, x, 1)
      const vb = sample(rows, rowStart, x, 2)
      r = to8(vr)
      g = to8(vg)
      b = to8(vb)
      if (colorType === 6)
        a = to8(sample(rows, rowStart, x, 3))
      else if (key && vr === key[0] && vg === key[1] && vb === key[2])
        a = 0
    }
    out[dest] = r
    out[dest + 1] = g
    out[dest + 2] = b
    out[dest + 3] = a
  }

  if (interlace) {
    let off = 0
    for (const [x0, y0, dx, dy] of ADAM7) {
      const w = Math.ceil((width - x0) / dx)
      const h = Math.ceil((height - y0) / dy)
      if (w <= 0 || h <= 0)
        continue
      const rowBytes = Math.ceil((w * bitsPerPixel) / 8)
      const { rows, next } = unfilter(raw, off, h, bpp, rowBytes)
      off = next
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++)
          writePixel(rows, y * rowBytes, x, ((y0 + y * dy) * width + x0 + x * dx) * 4)
      }
    }
  }
  else {
    const rowBytes = Math.ceil((width * bitsPerPixel) / 8)
    const { rows } = unfilter(raw, 0, height, bpp, rowBytes)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++)
        writePixel(rows, y * rowBytes, x, (y * width + x) * 4)
    }
  }
  return { width, height, data: out }
}
