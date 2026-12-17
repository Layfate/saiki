<h1 align="center">
  <img src="docs/banner.svg" alt="saiki: every named color, in your terminal" width="880">
</h1>

<p align="center">
  <strong>A fast color lookup CLI and library for the terminal.</strong><br>
  Search 1,347 named colors by kanji, romaji or English, find the nearest name for any value,<br>
  check contrast, and build palettes and scales.
</p>

<p align="center">
  <a href="https://github.com/Layfate/saiki/releases/latest"><img src="https://img.shields.io/github/v/release/Layfate/saiki?style=flat-square&color=005CAF&label=release" alt="Latest release"></a>
  <a href="https://github.com/Layfate/saiki/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Layfate/saiki/ci.yml?branch=main&style=flat-square&label=CI" alt="CI status"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A520.19-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 20.19 or newer">
  <img src="https://img.shields.io/badge/types-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="Written in TypeScript">
  <img src="https://img.shields.io/badge/runtime%20deps-1-E16B8C?style=flat-square" alt="One runtime dependency">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Layfate/saiki?style=flat-square&color=7B90D2" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#interactive-picker">Picker</a> ·
  <a href="#library">Library</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <img src="docs/demo.svg" alt="saiki sakura lists 桜 and 桜鼠; saiki #3a7bd5 shows every color format, contrast on white and black, tints, shades and the five nearest named colors" width="733">
</p>

## Table of contents

- [Features](#features)
- [Installation](#installation)
  - [Shell completions](#shell-completions)
- [Quick start](#quick-start)
- [Usage](#usage)
  - [Commands](#commands)
  - [Global flags](#global-flags)
  - [Palettes, scales and contrast](#palettes-scales-and-contrast)
  - [Scripting](#scripting)
- [Interactive picker](#interactive-picker)
- [Library](#library)
- [Configuration](#configuration)
- [Collections](#collections)
- [Terminal support](#terminal-support)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)
- [License](#license)

## Features

- **1,347 named colors** in three collections: Japanese traditional colors (日本の伝統色), CSS Color 4 and the xkcd color survey. You can add your own as JSON.
- **Fuzzy search in any script.** Type kanji (`桜`), kana (`さくら`, `サクラ`), romaji or English (`cherry blossom`): every Japanese color has an English name. Accents and romaji spellings are folded, so `kobai`, `kōbai`, `kohbai` and `koubai` all find 紅梅.
- **Forgives typos.** `sakurra` asks whether you meant Sakura. A guess is only ever a suggestion: commands never use one as a color.
- **Reverse lookup.** Give it any color and get the nearest named colors, ranked by CIEDE2000 (ΔE2000).
- **Every format.** Reads and writes hex, `rgb()`, `hsl()`, `hwb()`, `lab()`, `oklch()` and an approximate `cmyk()`. It also reads `lch()`, `oklab()` and `color()`. Colors are treated as opaque: transparency is ignored, with a warning.
- **Contrast you can trust.** WCAG 2.x ratios with AA/AAA checks, and APCA Lc alongside. `--fix` finds the closest color that passes, keeping the hue.
- **Color-blind checks.** Simulate protanopia, deuteranopia, tritanopia and achromatopsia, and flag palette pairs that become hard to tell apart.
- **Palettes from photos.** `saiki from photo.jpg` pulls out the dominant colors of a PNG or JPEG and names them.
- **Palettes and scales in OKLCH.** Six harmony schemes, optionally snapped to real named colors, Tailwind-style 50–950 scales, and mixes and gradients in OKLab or OKLCH.
- **Export.** CSS variables, SCSS, a Tailwind v4 `@theme` block, JSON, W3C design tokens, or a GIMP palette for GIMP, Inkscape, Krita and Aseprite.
- **Shell completions** for bash, zsh, fish and PowerShell.
- **Interactive picker.** Filter as you type, preview, and press Enter to copy.
- **Scriptable.** `--json` on every command (versioned with `"schema": 1`) and line-by-line stdin.
- **Works in any terminal.** Truecolor, 256-color, 16-color or plain output, with fallback colors picked by perceptual distance. `NO_COLOR` and `FORCE_COLOR` are respected.
- **Fast.** Cold start under 100 ms, and about 0.15 ms per nearest-color query. The only runtime dependency is [cac](https://github.com/cacjs/cac).

## Installation

saiki is installed from its [GitHub release](https://github.com/Layfate/saiki/releases/latest), which has the package tarball attached. It isn't on the npm registry yet.

```sh
npm install -g https://github.com/Layfate/saiki/releases/download/v0.3.1/saiki-0.3.1.tgz
```

Or run it without installing:

```sh
npx --package https://github.com/Layfate/saiki/releases/download/v0.3.1/saiki-0.3.1.tgz saiki sakura
```

Requires **Node.js 20.19 or newer**.

### Shell completions

Tab-complete commands, flags and their values (`--to`, `--scheme`, `--format`…):

| Shell | Add this |
|---|---|
| bash | `eval "$(saiki completion bash)"` in `~/.bashrc` |
| zsh | `eval "$(saiki completion zsh)"` in `~/.zshrc`, after `compinit` |
| fish | `saiki completion fish > ~/.config/fish/completions/saiki.fish` |
| PowerShell | `saiki completion pwsh \| Out-String \| Invoke-Expression` in your `$PROFILE` |

Windows PowerShell 5.1 completes flags once you've typed their first letter (`--f`); PowerShell 7 also completes a bare `--`.

## Quick start

```sh
saiki sakura                  # search by name
saiki 瑠璃                    # ...or by kanji
saiki るり                    # ...or by kana
saiki "#3a7bd5"               # a color: every format, contrast, nearest names
saiki contrast white "#3a7bd5"
saiki contrast "#8a8a8a" white --fix   # closest color that passes AA
saiki cvd red green ruri               # color-blindness check
saiki from photo.jpg                   # dominant colors of an image
saiki mix ruri sakura --steps 5
saiki palette ruri --scheme triadic
saiki scale nadeshiko
saiki export sakura --to tailwind
saiki                         # interactive picker
```

`saiki <query>` decides what to do: input that parses as a color (`#abc`, `3a7bd5`, `rgb(…)`, `oklch(…)`) shows its details and nearest names, and anything else runs a fuzzy search.

## Usage

### Commands

| Command | Description |
|---|---|
| `saiki <query>` | Smart default: color details for a color, fuzzy search for anything else. Opens the picker with no arguments, or reads stdin when it's piped. |
| `saiki find <name>` | Fuzzy search over kanji, kana, romaji, English names and hue tags. If nothing matches, it suggests close names and exits 1 (`suggestions` in `--json`). |
| `saiki near <color>` | Nearest named colors, ranked by ΔE2000. |
| `saiki info <color>` | All formats, WCAG and APCA contrast on white and black, tints and shades. |
| `saiki contrast <fg> <bg>` | WCAG ratio with AA / AA-large / AAA checks, plus APCA Lc and a usage hint. `--fix [aa\|aa-large\|aaa\|4.5\|lc60]` suggests the closest passing color (same hue, new lightness) and the closest named colors that pass; `--adjust bg` changes the background instead. |
| `saiki cvd <colors…>` | Each color as seen with protanopia, deuteranopia, tritanopia and achromatopsia. With several colors, lists pairs that drop below ΔE2000 8 for protan, deutan or tritan, and exits 1 if there are any. |
| `saiki mix <a> <b>` | Mix two colors in OKLab (`--space oklch` keeps chroma). `--ratio 0.25` or `25%` sets how much of `b`; `--steps 5` gives a gradient instead. |
| `saiki from <image>` | Dominant colors of a PNG or JPEG with their share and nearest name. `-n 8` for more, `--snap` to use the named colors, `--to tailwind` (or `css`, `scss`, `json`) to print a stylesheet. |
| `saiki palette <color>` | Color harmonies in OKLCH. `--scheme analogous` (default), `complementary`, `triadic`, `tetradic`, `split` or `mono`; `--snap` replaces each color with its nearest named color. |
| `saiki scale <color>` | A 50–950 scale in OKLCH. The input stays exact at the step closest to its lightness. |
| `saiki random [-n 5]` | Random named colors. |
| `saiki list` | Every color in the selected collections. |
| `saiki collections` | Built-in and custom collections. |
| `saiki pick` | The [interactive picker](#interactive-picker). |
| `saiki export <query\|color>` | `--to css`, `scss`, `tailwind`, `json`, `tokens` (W3C design tokens) or `gpl` (GIMP palette). Exports a name's matches, or a color's 50–950 scale (`--scale` for the top match's scale, `--name` to name it). |
| `saiki completion <shell>` | Prints a completion script for `bash`, `zsh`, `fish` or `pwsh`. See [Shell completions](#shell-completions). |

Anywhere a color is expected you can also pass a name: `saiki scale ruri`, `saiki contrast white kurenai`.

### Global flags

| Flag | Description |
|---|---|
| `--collection <ids>` | Comma-separated collection ids (`jp,css,xkcd`), custom ids, or a path to a `.json` file |
| `--limit <n>` | Maximum number of results (default `10`) |
| `--format <format>` | `hex`, `rgb`, `hsl`, `hwb`, `lab`, `oklch` or `cmyk`, for the value column, JSON `value` fields and `--copy` |
| `--lang <lang>` | `en` shows the romanized name first, `native` shows 漢字 first |
| `--json` | Machine-readable output |
| `--copy` | Copy the main result to the clipboard |
| `--no-color` | Plain output |

### Palettes, scales and contrast

<p align="center">
  <img src="docs/palette.svg" alt="A triadic palette of Ruri snapped to Japanese colors, and the 50–950 scale of Nadeshiko" width="632">
</p>

<p align="center">
  <img src="docs/contrast.svg" alt="saiki contrast white #3a7bd5: WCAG 4.22:1, AA-large, APCA Lc -74.3" width="632">
</p>

When a pair fails, `--fix` shows the smallest change that passes:

```console
$ saiki contrast "#8a8a8a" white --fix
  …
  fix for AA (4.5:1): darker text, same hue
  #767676  4.54:1  Lc 71.6  ΔE 7.59

  closest named colors that pass
  #696969  dimgray                   css  5.49:1  ΔE 13.03
  #656765  Nibi      鈍 · Dull gray  jp   5.70:1  ΔE 14.23
  #577C8A  Masuhana  舛花            jp   4.51:1  ΔE 14.85
```

Turn a photo into a theme:

```sh
saiki from sunset.jpg -n 6 --snap --to tailwind
```

Export straight into a stylesheet:

```console
$ saiki export sakura --to tailwind
@theme {
  --color-sakura: #FEDFE1;
  --color-sakuranezumi: #B19693;
}

$ saiki export "#3a7bd5" --to css --name brand
:root {
  --brand-50: #F1F6FD;
  --brand-100: #DFEBFB;
  …
  --brand-950: #0A2345;
}
```

`--to tokens` writes [W3C design tokens](https://www.designtokens.org/) (the 2025.10 format, with sRGB components and hex), and `--to gpl` writes a palette file that GIMP, Inkscape, Krita and Aseprite can load:

```console
$ saiki export ruri --scale --to tokens > tokens.json
$ saiki from photo.jpg -n 8 --to gpl > photo.gpl
$ saiki export sakura --to gpl
GIMP Palette
Name: sakura
Columns: 0
#
254 223 225	Sakura
177 150 147	Sakuranezumi
```

### Scripting

Every command accepts `--json`. Payloads carry `"schema": 1`, so scripts can rely on their shape:

```sh
saiki near "#3a7bd5" --json | jq -r '.results[0].name'   # windows blue
```

Pipe in colors or names, one per line:

```sh
printf 'ruri\n#ff0000\n' | saiki
cat brand-colors.txt | saiki --json > report.json
```

## Interactive picker

<p align="center">
  <img src="docs/pick.svg" alt="The saiki picker filtering for 'ao', with Aotake 青竹 selected and its details in a side panel" width="919">
</p>

Run `saiki pick`, or just `saiki` in a terminal. The list filters as you type, and the side panel (on terminals 90 or more columns wide) shows the selected color.

| Key | Action |
|---|---|
| Type, <kbd>Backspace</kbd>, <kbd>Ctrl</kbd>+<kbd>U</kbd> | Edit the filter |
| <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>Ctrl</kbd>+<kbd>P</kbd> / <kbd>N</kbd>, <kbd>PgUp</kbd> <kbd>PgDn</kbd>, <kbd>Home</kbd> <kbd>End</kbd> | Move |
| <kbd>Tab</kbd> | Cycle the copy format |
| <kbd>Shift</kbd>+<kbd>Tab</kbd> | Cycle the collection filter |
| <kbd>Enter</kbd> | Copy the value and exit |
| <kbd>Esc</kbd>, <kbd>Ctrl</kbd>+<kbd>C</kbd> | Quit |

The terminal is always restored, including on <kbd>Ctrl</kbd>+<kbd>C</kbd> and resize.

## Library

```sh
npm install https://github.com/Layfate/saiki/releases/download/v0.3.1/saiki-0.3.1.tgz
```

```ts
import { contrast, find, format, info, nearest, palette, parse, scale, suggest } from 'saiki'

find('sakura', { limit: 5 }) // ScoredColor[]
suggest('sakurra') // NamedColor[]: "did you mean" guesses when find() returns nothing
nearest('#3a7bd5', { k: 5 }) // { color, deltaE }[]
contrast('#fff', '#3a7bd5') // { wcag: 4.22, apca: -74.3, aa: false, aaLarge: true, … }
palette('#3a7bd5', 'triadic', { snap: true }) // { hex, named?, deltaE? }[]
scale('#3a7bd5') // { 50: '#F1F6FD', …, 950: '#0A2345' }
format('#3a7bd5', 'oklch') // 'oklch(0.5862 0.1533 257.23)'
parse('oklch(0.59 0.15 258)') // '#3F7CD5'
info('#3a7bd5') // all formats, contrast on white/black, tints and shades
fixContrast('#8a8a8a', '#fff', parseContrastTarget('aa')!) // { hex: '#767676', direction: 'darker', deltaE: 7.59 }
mix('#005caf', '#fedfe1', 0.5) // '#8C9FCB'; gradient(a, b, steps) for a ramp
simulateCvd('#ff0000', 'deuteranopia') // '#A39000'
cvdConflicts(['red', 'green']) // [{ a: 0, b: 1, type: 'protanopia', deltaE: 7.55, … }]
extractPalette(rgbaPixels, { count: 5 }) // [{ hex, share }], from canvas ImageData or any decoder
exportColors([{ name: 'brand', value: '#3a7bd5' }], 'tokens') // also 'css', 'scss', 'tailwind', 'json', 'gpl'
```

The `saiki` entry searches every bundled collection by default. To bundle only the data you need, import the data-free core and individual collections:

```ts
import { find, nearest } from 'saiki/core'
import { jp } from 'saiki/data/jp'

find('ruri', { collections: [jp] })
nearest('#3a7bd5', { collections: [jp], k: 3 })
```

Every function is pure and synchronous, with no I/O (image decoding lives in the CLI; `extractPalette` takes raw RGBA pixels). Functions that take a color accept any format `parse()` understands, and throw a `TypeError` for invalid input and a `RangeError` for an out-of-range number. Full type definitions are included.

## Configuration

saiki reads `config.json` and custom collections from `$XDG_CONFIG_HOME/saiki/`, which defaults to `~/.config/saiki/` (`%USERPROFILE%\.config\saiki\` on Windows). Set `SAIKI_CONFIG_DIR` to use another folder.

```json
{
  "collections": ["jp", "css", "brand"],
  "format": "hex",
  "limit": 10,
  "lang": "en"
}
```

### Custom collections

Every `*.json` file in the `collections/` folder becomes a collection. You can also pass a file directly with `--collection ./brand.json`:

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

A plain array of colors works too; the file name then becomes the id. `hex` accepts any color format saiki understands. Mistakes are all reported at once, with their location:

```console
$ saiki --collection ./brand.json find ocean
saiki: Invalid collection file:
  • ./brand.json: colors[1] ("Broken"): "#12345G" is not a valid color
  • ./brand.json: colors[2] is missing a "name"
```

## Collections

| id | Collection | Colors | Source |
|---|---|---:|---|
| `jp` | Japanese traditional colors (日本の伝統色) | 250 | [iroiro](https://github.com/antfu/iroiro) (MIT), citing *The Traditional Colors of Japan* (PIE BOOKS, 2007); English names written for saiki |
| `css` | CSS Color Module Level 4 named colors | 148 | [W3C](https://www.w3.org/TR/css-color-4/#named-colors) |
| `xkcd` | xkcd color survey | 949 | [xkcd.com/color/rgb](https://xkcd.com/color/rgb/) (CC0) |

Full attributions are in [`data/LICENSES.md`](data/LICENSES.md).

## Terminal support

| | |
|---|---|
| **Color depth** | Detected in this order: `NO_COLOR` → `FORCE_COLOR=0..3` → truecolor hints (`COLORTERM`, Windows Terminal, iTerm2, VS Code, WezTerm, Ghostty, kitty…) → `TERM=*256*` → 16 colors on a TTY → plain. |
| **Fallback** | On 256- and 16-color terminals, each color maps to the palette entry nearest in OKLab, so swatches still look right. |
| **Readability** | Swatch labels are black or white, whichever has more APCA contrast. A swatch never stands alone: its hex and name are always printed beside it. |
| **Clipboard** | `clip.exe` on Windows, `pbcopy` on macOS, `wl-copy` / `xclip` / `xsel` on Linux, with OSC 52 as a fallback (works over SSH in supporting terminals). |
| **Platforms** | Tested in CI on Windows, macOS and Linux. |

## Contributing

Issues and pull requests are welcome. To work on saiki locally (Node.js 22.18+ and pnpm):

```sh
git clone https://github.com/Layfate/saiki.git
cd saiki
pnpm install
pnpm check         # data check, typecheck, lint, build and tests: everything CI runs
```

| Script | What it does |
|---|---|
| `pnpm build:data` | Regenerates `src/data/*.ts` from the untouched sources in `data/raw/` |
| `pnpm build` | Builds `dist/` with tsdown |
| `pnpm test` | Runs vitest (the CLI tests need a build first) |
| `pnpm docs:images` | Re-renders the README screenshots in `docs/` from real CLI output |
| `pnpm release` | Bumps the version; pushing the `v*` tag publishes the release |

The project layout and design notes are in [IMPLEMENTATION.md](IMPLEMENTATION.md).

## Acknowledgements

- [antfu/iroiro](https://github.com/antfu/iroiro), which started this, and its Japanese color data
- [culori](https://culorijs.org) for the color math, bundled into the build
- [APCA](https://github.com/Myndex/apca-w3) for the perceptual contrast model
- [Machado, Oliveira & Fernandes (2009)](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html) for the color vision deficiency model
- [jpeg-js](https://github.com/jpeg-js/jpeg-js) for JPEG decoding, bundled into the build
- [xkcd](https://xkcd.com/color/rgb/) for the color survey

## License

[MIT](LICENSE). Color data and bundled code keep their own licenses; see [data/LICENSES.md](data/LICENSES.md).

<p align="center">
  <sub>If saiki is useful to you, a ⭐ on <a href="https://github.com/Layfate/saiki">GitHub</a> helps other people find it.</sub>
</p>
