# saiki

> Every named color, in your terminal.

A fast color lookup CLI and library: 1,347 named colors from Japanese traditional colors (日本の伝統色), CSS and the xkcd color survey, plus any collections of your own. Search by kanji, romaji or English, find the nearest named color for any value, check contrast, and build palettes and scales.

Inspired by [antfu/iroiro](https://github.com/antfu/iroiro).

```sh
npx saiki sakura
```

```
  ██████  #FEDFE1  Sakura        桜    jp  pink
  ██████  #B19693  Sakuranezumi  桜鼠  jp  orange
```

```sh
npx saiki "#3a7bd5"
```

```
  ████████████  #3A7BD5
  rgb(58 123 213)   hsl(214.8 64.9% 53.1%)   hwb(214.8 22.7% 16.5%)
  oklch(0.5862 0.1533 257.23)   lab(50.89 2.6 -53.35)   cmyk(72.8% 42.3% 0% 16.5%)
  on white 4.22:1 AA-large Lc 68.8 · on black 4.97:1 AA Lc -32.9
  tints ████████████████  shades ████████████████

  nearest named
  ██████  #3778BF  windows blue   xkcd  ΔE 2.97
  ██████  #0D75F8  deep sky blue  xkcd  ΔE 3.80
  ...
```

## Install

```sh
npm i -g saiki     # or: pnpm add -g saiki
```

Requires Node.js 20.19 or newer.

## Commands

| Command | What it does |
|---|---|
| `saiki <query>` | Smart default: a color shows `info` + nearest names; anything else runs a fuzzy `find`. With no arguments it opens `pick`, or reads stdin when piped. |
| `saiki find <name>` | Fuzzy search over kanji, romaji, English names and hue tags. `kobai`, `kōbai`, `kohbai` and `koubai` all find 紅梅. |
| `saiki near <color>` | Nearest named colors, ranked by ΔE2000. |
| `saiki info <color>` | Every format, WCAG + APCA contrast on white and black, tints and shades. |
| `saiki contrast <fg> <bg>` | WCAG 2.x ratio with AA/AAA checks, plus APCA Lc. |
| `saiki palette <color> [--scheme s] [--snap]` | Harmonies in OKLCH: `analogous` (default), `complementary`, `triadic`, `tetradic`, `split`, `mono`. `--snap` replaces each color with its nearest named color. |
| `saiki scale <color>` | A Tailwind-style 50–950 scale in OKLCH. The input stays exact at its closest step. |
| `saiki random [-n 5]` | Random named colors. |
| `saiki list` | Every color in the selected collections. |
| `saiki collections` | The collections available, built-in and custom. |
| `saiki pick` | Interactive picker (see below). |
| `saiki export <query\|color> --to css\|scss\|tailwind\|json` | Export the matches for a name, or the 50–950 scale of a color (`--scale` for the scale of a name's top match, `--name` to name it). |

Colors can be given as `#abc`, `#3a7bd5`, `3a7bd5`, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`, `cmyk()`, or as a name (`saiki scale ruri`).

### Global flags

| Flag | |
|---|---|
| `--collection jp,css,xkcd` | Collections to use: ids, custom ids, or a path to a `.json` file |
| `--limit N` | Max results (default 10) |
| `--format hex\|rgb\|hsl\|hwb\|lab\|oklch\|cmyk` | Format of the value column, JSON `value` fields and `--copy` |
| `--lang en\|native` | Show the romanized or the native name first |
| `--json` | Machine-readable output. Every payload carries `"schema": 1` |
| `--copy` | Copy the main result to the clipboard |
| `--no-color` | Disable color (`NO_COLOR` and `FORCE_COLOR=0..3` are respected too) |

### Piping

```sh
printf 'ruri\n#ff0000\n' | saiki
cat colors.txt | saiki --json
```

Each line is a color or a name, handled the same way as the smart default.

### Picker

`saiki pick` (or plain `saiki` in a terminal) opens a full-screen list that filters as you type, with a detail panel on terminals that are 90 or more columns wide.

| Key | |
|---|---|
| type / Backspace / Ctrl+U | Edit the filter |
| ↑ ↓, Ctrl+P / Ctrl+N, PgUp / PgDn, Home / End | Move |
| Tab | Cycle the copy format |
| Shift+Tab | Cycle the collection filter |
| Enter | Copy the value and exit |
| Esc / Ctrl+C | Quit |

## Terminal support

Color depth is detected in this order: `NO_COLOR` → `FORCE_COLOR` → truecolor hints (`COLORTERM`, Windows Terminal, iTerm, VS Code, WezTerm, …) → `TERM=*256*` → 16 colors on a TTY → plain. On 256- and 16-color terminals each swatch uses the palette entry nearest in OKLab, so colors still look right. Swatch labels are black or white, whichever has more APCA contrast. A swatch never stands alone: the hex and name are always printed next to it.

Clipboard: `clip.exe` on Windows, `pbcopy` on macOS, `wl-copy` / `xclip` / `xsel` on Linux, and OSC 52 as a fallback, which also works over SSH in terminals that support it.

## Config and custom collections

Config lives in `$XDG_CONFIG_HOME/saiki/` (default `~/.config/saiki/`; on Windows, `%USERPROFILE%\.config\saiki\`). `SAIKI_CONFIG_DIR` overrides it.

`config.json`:

```json
{
  "collections": ["jp", "css", "brand"],
  "format": "hex",
  "limit": 10,
  "lang": "en"
}
```

Every `*.json` in `collections/` is loaded as a custom collection. A file can be a plain array (the id comes from the file name) or an object:

```json
{
  "id": "brand",
  "title": "Acme brand",
  "colors": [
    { "name": "Acme Ocean", "hex": "#0077BE", "tags": ["primary"] },
    { "name": "夕焼け", "romanized": "Yuuyake", "en": "Sunset", "hex": "oklch(0.72 0.17 45)" }
  ]
}
```

`hex` takes any color format saiki understands. Problems are reported all at once, with their location:

```
saiki: Invalid collection file:
  • brand.json: colors[1] ("Broken"): "#12345G" is not a valid color
  • brand.json: colors[2] is missing a "name"
```

## Library

```ts
import { contrast, find, format, info, nearest, palette, parse, scale } from 'saiki'

find('sakura', { limit: 5 }) // ScoredColor[]
nearest('#3a7bd5', { k: 5 }) // { color, deltaE }[]
contrast('#fff', '#3a7bd5') // { wcag: 4.22, apca: -74.3, aa, aaLarge, aaa, aaaLarge }
palette('#3a7bd5', 'triadic', { snap: true }) // { hex, named?, deltaE? }[]
scale('#3a7bd5') // { 50: '#F1F6FD', …, 950: '#0A2345' }
format('#3a7bd5', 'oklch') // 'oklch(0.5862 0.1533 257.23)'
parse('oklch(0.59 0.15 258)') // '#3F7CD5'
info('#3a7bd5') // formats, contrast on white/black, tints, shades
```

The `saiki` entry searches every bundled collection by default. To ship only the data you need, use the data-free core with individual collections:

```ts
import { find, nearest } from 'saiki/core'
import { jp } from 'saiki/data/jp'

find('ruri', { collections: [jp] })
nearest('#3a7bd5', { collections: [jp], k: 3 })
```

Every function is pure and synchronous. Functions that take a color accept any format `parse` understands, and throw a `TypeError` on invalid input.

## Collections

| id | Collection | Colors | Source |
|---|---|---|---|
| `jp` | Japanese traditional colors (日本の伝統色) | 250 | [iroiro](https://github.com/antfu/iroiro) (MIT), values from *The Traditional Colors of Japan* (PIE BOOKS, 2007) |
| `css` | CSS Color Module Level 4 named colors | 148 | W3C |
| `xkcd` | xkcd color survey | 949 | [xkcd.com/color/rgb](https://xkcd.com/color/rgb/) (CC0) |

Full attributions: [`data/LICENSES.md`](data/LICENSES.md).

## Development

```sh
pnpm install
pnpm build:data   # regenerate src/data/*.ts from data/raw/
pnpm build
pnpm test
pnpm check        # everything CI runs
```

Development needs Node.js 22.18 or newer. Releases go through `pnpm release` (bumpp): pushing a `v*` tag publishes to npm with provenance (this needs the `NPM_TOKEN` secret) and creates a GitHub release.

## License

MIT
