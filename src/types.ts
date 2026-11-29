export type Vec3 = [number, number, number]

export interface NamedColor {
  /** Stable, URL-safe id: `"jp/nadeshiko"`. */
  id: string
  /** Collection id: `"jp"`. */
  collection: string
  /** Uppercase 6-digit hex: `"#DC9FB4"`. */
  hex: string
  /** Display name in the original language: `"撫子"`. */
  name: string
  /** Romanized reading: `"Nadeshiko"`. */
  romanized?: string
  /** English gloss, when known. */
  en?: string
  /** Hue family plus manual tags: `["pink"]`. */
  tags?: string[]
  /** OKLab coordinates, precomputed for nearest-color search. */
  oklab: Vec3
}

export interface Collection {
  id: string
  /** Human-readable collection title. */
  title: string
  colors: NamedColor[]
}

export interface ScoredColor extends NamedColor {
  score: number
}

export interface NearestMatch {
  color: NamedColor
  deltaE: number
}

export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'hwb' | 'lab' | 'oklch' | 'cmyk'

export const COLOR_FORMATS: readonly ColorFormat[] = [
  'hex',
  'rgb',
  'hsl',
  'hwb',
  'lab',
  'oklch',
  'cmyk',
]

export type HueFamily = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'purple' | 'pink' | 'brown' | 'gray'
