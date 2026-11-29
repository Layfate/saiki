import type { Collection } from '../types'
import { css } from './css'
import { jp } from './jp'
import { xkcd } from './xkcd'

export { css, jp, xkcd }

/** Every bundled collection, in default search order. */
export const builtinCollections: Collection[] = [jp, css, xkcd]
