# saiki — Implementation Plan

> Every named color, in your terminal.
> A modern, multi-collection color lookup CLI + library. Inspired by [antfu/iroiro](https://github.com/antfu/iroiro) and built to go well past it.
>
> **Status (2026-11-29):** M0–M5 are implemented (everything except the `cn` collection and the web companion). See "Implementation notes" at the end for where the build differs from this plan.

---

## 1. Why build this: where iroiro stops

iroiro (`npx iroiro <name>`) is a ~60-line CLI that substring-matches one list of ~250 traditional Japanese colors and prints truecolor swatches. Nobody has updated it since 2022.

| Capability | iroiro | saiki |
|---|---|---|
| Collections | 1 (Japanese traditional) | 4 built in (Japanese, Chinese, CSS, xkcd) + your own JSON |
| Search | substring on the romanized/English name | fuzzy search over kanji, romaji, English and tags, ignores accents |
| Reverse lookup (hex → name) | ✗ | ✓ nearest named colors, ranked by ΔE2000 |
| Input formats | names only | names, `#hex`, `rgb()`, `hsl()`, `oklch()`, piped stdin |
| Conversions | ✗ | hex, rgb, hsl, hwb, lab, oklch, cmyk (approx.) |
| Contrast | ✗ | WCAG 2.x ratio + APCA Lc, pass/fail badges |
| Palettes | ✗ | complementary, analogous, triadic, tetradic, split, mono, snapped to named colors |
| Scales | ✗ | Tailwind-style 50–950 scale built in OKLCH |
| Interactive mode | ✗ | `saiki pick`: filter as you type, copy on Enter |
| Clipboard | ✗ | `--copy` (native clip/pbcopy/wl-copy/xclip, no extra dependency) |
| Export | ✗ | CSS vars, SCSS, Tailwind config, JSON |
| Machine output | ✗ | `--json` on every command |
| Terminal support | truecolor only | truecolor → 256 → 16 → plain; respects `NO_COLOR`/`FORCE_COLOR` |
| Library API | bare `getColors()` | typed, tree-shakeable, data split per collection |

---

## 2. Tech stack

| Concern | Choice | Reason |
|---|---|---|
| Language | TypeScript, ESM only, Node ≥ 20.19 at runtime (≥ 22.18 to develop) | modern baseline, no CJS build to maintain |
| Color math | [`culori`](https://culorijs.org) (MIT) | OKLab/OKLCH, ΔE2000, gamut mapping, every format we need |
| CLI args | [`cac`](https://github.com/cacjs/cac) | tiny, typed subcommands |
| Terminal color | hand-written ANSI layer (~100 lines) | we need 256/16-color fallback chosen by perceptual distance, which chalk doesn't do |
| Interactive TUI | raw-mode stdin + ANSI, no framework | keeps startup fast; Ink/React costs too much at startup |
| Fuzzy search | hand-written scorer | needs kanji + romaji + diacritic folding; fuse.js is heavy and weak on CJK |
| Build | `tsdown` (or `tsup`) | single ESM bundle + `.d.ts` |
| Tests | `vitest` | |
| Lint | `@antfu/eslint-config` | |
| Release | `bumpp` + GitHub Actions publish with npm provenance | |

**Runtime dependencies: `cac` only.** culori is bundled (tree-shaken) into `dist/`, because loading its ~200 unbundled ESM files cost about 80 ms at startup.

---

## 3. Package name

**Decided: `saiki`** (unscoped; free on npm as of 2026-11-29). The command is `saiki`. A short alias was dropped: `sk` already belongs to the skim fuzzy finder.

---

## 4. Color data

### 4.1 Collections

| id | Collection | ~Count | Source | License / note |
|---|---|---|---|---|
| `jp` | Japanese traditional (日本の伝統色) | 250 | iroiro `colors.json` | MIT (keep the iroiro copyright notice); values cite *The Traditional Colors of Japan*, PIE BOOKS 2007 |
| `cn` | Chinese traditional (中国传统色) | 500+ | [secai](https://github.com/Jungzl/secai) or zhongguose data | **Check the license before bundling.** If it's unclear, ship it as an optional download |
| `css` | CSS Color Module 4 named colors | 148 | W3C spec | facts from a spec, free to use |
| `xkcd` | xkcd color survey | 949 | xkcd.com/color/rgb.txt | CC0 |

You can add your own via `~/.config/saiki/collections/*.json` or `--collection ./my-colors.json`.

### 4.2 Normalized schema

```ts
interface NamedColor {
  id: string              // "jp/nadeshiko", stable and URL-safe
  collection: string      // "jp"
  hex: string             // "#DC9FB4", uppercase, 6 digits
  name: string            // display name in the original language: "撫子"
  romanized?: string      // "Nadeshiko"
  en?: string             // "Pink (fringed) dianthus"; English gloss when we have one
  tags?: string[]         // ["pink", "flower"]; derived hue family + manual tags
  oklab: [number, number, number] // precomputed at build time for nearest search
}
```

### 4.3 Build pipeline: `scripts/build-data.ts`

1. Read the raw sources in `data/raw/` (committed, untouched).
2. Normalize each into `NamedColor[]`: casing, trimming, slug IDs, de-duplicating within a collection.
3. **Validate:** hex is well-formed, no duplicate IDs, every entry has a name. CI fails on any error.
4. Compute OKLab, plus a hue-family tag (red/orange/yellow/green/cyan/blue/purple/pink/brown/gray) from OKLCH.
5. Write `src/data/<id>.ts` (one module per collection so the library tree-shakes), plus `data/LICENSES.md` with the source attributions.

---

## 5. CLI design

```
saiki <query>                   smart default (see 5.1)
saiki find <name>               fuzzy name search
saiki near <color>              nearest named colors (reverse lookup)
saiki info <color>              all formats + contrast + tints/shades
saiki contrast <fg> <bg>        WCAG + APCA
saiki palette <color> [--scheme analogous|complementary|triadic|tetradic|split|mono]
saiki scale <color>             50–950 scale in OKLCH
saiki random [-n 5]
saiki list [--collection jp]
saiki pick                      interactive picker
saiki export <query|color> --to css|scss|tailwind|json
```

**Global flags:** `--collection jp,cn,css,xkcd` · `--limit N` · `--format hex|rgb|hsl|oklch` · `--json` · `--copy` · `--no-color` · `--lang en|native`

### 5.1 Smart default: one command does the right thing

`saiki <query>` tries to parse the input as a color first (`#abc`, `abc123`, `rgb(...)`, `oklch(...)`):
- **It parses as a color:** show `info` plus the 5 nearest named colors.
- **It doesn't parse:** run a fuzzy `find`.
- **No args, stdin is a TTY:** open `pick`.
- **No args, stdin is piped:** read one color or name per line (`cat colors.txt | saiki --json`).

### 5.2 Output sketch

```
$ saiki sakura

  ██████  #FEDFE1  Sakura    桜      jp   pink
  ██████  #FFB7C5  Cherry blossom pink   xkcd
  ██████  #F8C3CD  Taikoh    退紅    jp   pink

$ saiki "#3a7bd5"

  ██████████  #3A7BD5
  rgb(58 123 213)   hsl(215 65% 53%)   oklch(0.59 0.15 258)
  on white 4.27:1 AA-large · on black 4.92:1 AA

  nearest named
  ██  #2E5C6E  Ruri-iro  瑠璃色  jp   ΔE 4.1
  ██  #4169E1  royalblue          css  ΔE 5.3
  ...
```

(Values are illustrative.) On every swatch, black or white label text is picked by APCA contrast, not by a naive lightness check.

### 5.3 Interactive picker: `saiki pick`

- Full-screen list with a live filter input. ↑/↓ (or Ctrl+P/Ctrl+N) to move, Tab to cycle the copy format, Shift+Tab to cycle the collection filter. (j/k and `c` would collide with typing in the filter.)
- A side panel shows the selected color's `info`.
- Enter copies the value in the current format and exits. Esc quits.
- Restore the terminal on exit and on SIGINT. Repaint on resize.

### 5.4 Terminal capability detection: `src/term/detect.ts`

Settings are applied in this priority order:
1. `NO_COLOR` turns color off.
2. `FORCE_COLOR=0..3` forces a level.
3. `COLORTERM=truecolor|24bit`, Windows Terminal (`WT_SESSION`), or a modern `TERM_PROGRAM` gives truecolor.
4. A `TERM` containing `256` gives 256 colors.
5. Otherwise 16 colors if stdout is a TTY, else plain.

**Fallback mapping:** each color maps to the xterm-256 / ANSI-16 entry nearest in OKLab, so swatches still look right on old terminals.

---

## 6. Library API: `src/index.ts`

```ts
import { find, nearest, info, contrast, palette, scale, parse, format } from 'saiki'
import { jp } from 'saiki/data/jp'   // collections can be imported individually

find('sakura', { collections: [jp], limit: 10 })   // NamedColor[] with a score
nearest('#3a7bd5', { k: 5 })                      // { color, deltaE }[]
contrast('#fff', '#3a7bd5')                       // { wcag: 4.27, apca: -62.1, aa, aaa, aaLarge }
palette('#3a7bd5', 'triadic', { snap: true })     // snapped to the nearest named colors
scale('#3a7bd5')                                  // Record<50|100|...|950, string>
format('#3a7bd5', 'oklch')                        // "oklch(0.59 0.15 258)"
```

Every function is pure and synchronous, with no I/O. All I/O lives in the CLI layer.

---

## 7. Core algorithms

### 7.1 Fuzzy search: `src/core/search.ts`
- Each color is indexed under several keys: `name`, `romanized`, `en`, `tags`, `id`.
- **Normalization:** NFKD, strip diacritics, lowercase, unify romaji long vowels (`oh`/`ou`/`ō` → `o`), so `kohbai`, `kōbai` and `koubai` all match.
- **Scoring tiers:** exact (1000) > prefix (500) > word-boundary (300) > subsequence with a penalty per gap (≤200), then a small bonus for the `name`/`romanized` keys. Ties break by collection order, then by name.
- CJK input matches against `name` directly by substring.
- Kana input is also converted to romaji (`src/core/kana.ts`) and matched against each color's reading, starting on a syllable. It never searches English names.
- `normalize` folds `sy`/`cy`/`jy` (Gunjyo, Cyohsyun) into Hepburn, because the iroiro data mixes romanization styles.
- `suggest()` is separate from `find()`: edit distance with neighbor swaps, allowing 1 typo in 3–5 letters, 2 in 6–9 and 3 from 10. `find()` stays strict because commands use its top hit as a color, and a wrong guess there would be silent.

### 7.2 Nearest color: `src/core/nearest.ts`
- With about 1,850 colors, brute force is fine: scan the OKLab Euclidean distance (precomputed) to get the top `128 + 8k` candidates. (Before 0.3.1 this was `k×4`, which was too few: ~7.5% of `k = 1` results were wrong.)
- Re-rank those candidates with **ΔE2000** (`culori.differenceCiede2000`).
- Target under 2 ms per query; no spatial index needed.

### 7.3 Palettes and scales
- **Harmonies:** rotate hue in OKLCH (perceptually even), map out-of-gamut results back into sRGB with `culori.toGamut`, then optionally snap to the nearest named color.
- **Scale:** fix the hue and pick lightness/chroma stops in OKLCH (L ≈ 0.97 → 0.25, chroma peaking around 500). The input color sits at whichever step its own lightness is closest to.

### 7.4 Contrast
- WCAG 2.x relative-luminance ratio with the AA / AA-large / AAA flags.
- APCA Lc (APCA-W3 0.1.9 constants), shown as the second number.

### 7.5 Clipboard: `src/cli/clipboard.ts`
- Spawn the platform tool: Windows `clip.exe` (pipe text, or `Set-Clipboard` for Unicode safety), macOS `pbcopy`, Wayland `wl-copy`, X11 `xclip -selection clipboard` / `xsel`.
- If none is available, fall back to OSC 52, which works over SSH in supporting terminals.

---

## 8. Project structure

```
saiki/
├─ bin/saiki.mjs            # #!/usr/bin/env node → dist/cli.mjs
├─ data/
│  ├─ raw/                    # untouched source files
│  └─ LICENSES.md             # generated attributions
├─ scripts/build-data.ts
├─ src/
│  ├─ index.ts                # public library API
│  ├─ types.ts
│  ├─ data/{jp,cn,css,xkcd}.ts  # generated
│  ├─ core/
│  │  ├─ parse.ts  format.ts  search.ts  nearest.ts
│  │  ├─ contrast.ts  palette.ts  scale.ts
│  ├─ term/
│  │  ├─ detect.ts  ansi.ts  swatch.ts  table.ts
│  └─ cli/
│     ├─ index.ts             # cac wiring + smart default
│     ├─ commands/{find,near,info,contrast,palette,scale,random,list,pick,export}.ts
│     ├─ pick/                # TUI: state.ts, render.ts, input.ts
│     ├─ clipboard.ts  config.ts  stdin.ts
├─ test/
│  ├─ core/*.test.ts
│  ├─ cli/*.test.ts           # spawn the CLI with NO_COLOR, snapshot the output
│  └─ fixtures/
├─ .github/workflows/{ci,release}.yml
├─ package.json  tsconfig.json  tsdown.config.ts  eslint.config.js
├─ README.md  LICENSE (MIT)
└─ IMPLEMENTATION.md
```

---

## 9. Milestones

> **Status:** M0–M5 all shipped together as 0.1.0 (2026-11-29), so the version numbers below are historical. 0.2.0 and 0.3.0 are described at the end of this section.

### M0: Scaffold (½ day)
- `git init`, pnpm, TS, tsdown, vitest, eslint, CI on a matrix of {windows, macos, ubuntu} × Node {20, 22}.
- **Done when:** `pnpm build && pnpm test` passes in CI.

### M1: Data and core (1–2 days)
- `build-data.ts` with the `jp`, `css` and `xkcd` collections, plus validation.
- `parse`, `format`, `search`, `nearest`, `contrast`.
- **Done when:**
  - Unit tests cover the parse/format round trip across all formats.
  - ΔE2000 matches the Sharma reference pairs within 1e-4.
  - `find('kobai')` returns 紅梅 first.

### M2: CLI v0.1 (1–2 days)
- Terminal detection, ANSI rendering with 256/16 fallback, swatch rows.
- Smart default, plus `find`, `near`, `info`, `contrast`, `list`, `random`, `--json`, `--limit`, `--collection`, `--copy`.
- **Done when:**
  - Snapshot tests pass.
  - `npx` cold start is under 100 ms on a warm cache (measured with `hyperfine`).
  - Output looks right in Windows Terminal, PowerShell 5 conhost (16-color fallback) and macOS Terminal.

### M3: Creative tools v0.2 (1–2 days)
- `palette`, `scale`, `export` (css/scss/tailwind/json), piped stdin.
- **Done when:**
  - Harmonies stay inside the sRGB gamut.
  - A Tailwind export pastes cleanly into a v4 `@theme` block.

### M4: Interactive picker v0.3 (2 days)
- `saiki pick` as described in 5.3.
- **Done when:**
  - Filtering is instant over all collections.
  - The terminal is always restored, including on Ctrl+C.
  - Works on Windows.

### M5: More data and config v0.4 (1 day)
- Add the `cn` collection if its license allows. Support custom collections and the config file `~/.config/saiki/config.json` (default collections, format, limit).
- **Done when:** custom JSON is validated and gives friendly error messages.

### M6: Release v1.0 (½ day)
- README with a GIF of the picker, a library API reference, `data/LICENSES.md`.
- Publish through GitHub Actions with provenance.

### 0.2.0: English names, accessibility, images
- English glosses for every `jp` color (`data/raw/jp-en.json`, keyed by kanji; `build:data` fails if it drifts from the iroiro source).
- `contrast --fix`: binary search on OKLCH lightness in both directions, keeping hue and as much chroma as sRGB allows; the smaller ΔE2000 change wins. Also lists the closest named colors that pass.
- `cvd`: Machado et al. (2009) matrices at severity 1 in linear sRGB, plus achromatopsia as luminance. Conflicts (ΔE2000 < 8 where the originals were ≥ 8) are checked for the three dichromacies only.
- `mix` / `gradient` in OKLab or OKLCH (shorter hue arc; grays borrow the other color's hue).
- `from <image>`: PNG decoded with `node:zlib` (all color types and bit depths, Adam7, tRNS), JPEG with bundled jpeg-js in a lazy chunk. 15-bit histogram, then weighted k-means in OKLab with deterministic farthest-point seeding.
- **Done when:** `pnpm check` passes; the PNG decoder matches Pillow byte for byte on the fixtures; cold start is unchanged.

### 0.3.0: Completions and design-tool exports
- `saiki completion bash|zsh|fish|pwsh`: `src/cli/completion.ts` reads commands and flags from the cac instance, so the scripts follow the CLI; value hints (`--to`, `--scheme`…) are passed in from `src/cli/index.ts`. Loaded lazily, so cold start is unchanged.
- `export --to tokens` (DTCG 2025.10 color objects) and `--to gpl` (GIMP palette); both read `ExportEntry.hex`, falling back to parsing `value`.
- Windows PowerShell 5.1 never calls native completers for a bare `-` or `--`, so flags complete from the first letter there.
- **Done when:** `pnpm check` passes; the bash and pwsh scripts complete in tests; CI syntax-checks zsh and drives fish and PowerShell 7.

### Later (optional)
- **Web companion:** static site (Vite) that reuses `src/core`, with shareable URLs like `saiki.app/#3a7bd5`.
- ~~Image palette extraction~~: shipped in 0.2.0 as `saiki from`.
- Alpha channel support (parse, format, contrast over a background, export).
- ~~Shell completions and more export targets (W3C design tokens, GIMP `.gpl`)~~: shipped in 0.3.0.
- More collections (RAL-free/open sets, Wikipedia color lists, a Filipino *kulay* set if a good source turns up).
- Editor extensions (VS Code hover: nearest named color for any hex in the code).

---

## 10. Quality bar

- **Performance:** cold start under 100 ms, any query under 5 ms, unpacked package under 400 KB.
- **Correctness:** color math tested against culori and reference values; CLI output snapshot-tested with color off.
- **Accessibility:** never rely on color alone. Every swatch row also prints its hex value and name.
- **Cross-platform:** CI on Windows, macOS and Linux; Windows has its own clipboard and terminal-detection paths.
- **Stable JSON:** `--json` output is versioned (`"schema": 1`), so scripts can depend on it.

---

## 11. Risks and open questions

| Risk | Mitigation |
|---|---|
| License of the Chinese color data is unclear | Check it before M5; if it's unclear, make it an opt-in download or leave it out |
| ~~The npm name `chromix` is taken~~ | Resolved: renamed to `saiki` |
| Legacy Windows conhost lacks truecolor | The 16-color fallback via OKLab nearest is tested in CI with `FORCE_COLOR=1` |
| A raw-mode TUI on Windows has edge cases | Test in Windows Terminal + PowerShell early in M4; keep a non-interactive fallback (`find`) |
| Bundled data makes the package bigger | Split data per collection; precompute OKLab instead of shipping extra fields |

**Decisions for the owner:**
1. ~~Final package name / npm scope.~~ `saiki`.
2. Include the Chinese collection at v1 or later?
3. Is the web companion in scope for v1?

---

## 12. Implementation notes

Where the build differs from the plan above, and why:

- **culori is bundled**, not a runtime dependency (see §2). Cold start is about 65–80 ms on Windows, against 135–150 ms unbundled.
- **TypeScript 6** is pinned: typescript-eslint doesn't support TS 7.0 yet, and tsdown's TS 7.0 support is deprecated. Move to TS ≥ 7.1 once typescript-eslint supports it.
- **Dev tooling needs Node ≥ 22.18** (vitest, tsdown, bumpp). The published package still runs on Node 20.19+, which CI checks with a separate smoke job.
- **Exports:** `saiki` (searches every bundled collection by default), `saiki/core` (data-free; `collections` required), `saiki/data/{jp,css,xkcd}`.
- **Bare hex** is a color only if it contains a digit (`3a7bd5`), so words like `facade` stay searchable. `#facade` is always a color.
- **`oklch()` output** uses 4/4/2 decimals, enough for every sRGB color to round-trip through `parse()` within one 8-bit step. Marginally out-of-gamut input (from rounding) is clamped; real out-of-gamut input is gamut-mapped in OKLCH.
- **Fuzzy subsequence** matches are kept only when they are close (one or two short gaps), so `sakra` finds Sakura but `kobai` no longer pulls in 黒橡.
- **Extra command:** `saiki collections` lists built-in and custom collections.
- **Config dir:** `$XDG_CONFIG_HOME/saiki` or `~/.config/saiki` on every OS; `SAIKI_CONFIG_DIR` overrides it (the tests use this).
- **`cn`:** not included; the license question (§11) is still open.
- **English glosses** for `jp` aren't in the iroiro source, so saiki ships its own (0.2.0). They're literal or common translations (蘇芳 → Sappanwood, 瓶覗 → Glimpse into the vat). Names that are proper nouns or have no good English stay romanized (Onando, Asagi). In listings the gloss follows the kanji, and in search an English match scores 10 lower than a native name match, so `violet` still puts CSS `violet` above 菫.
- **jpeg-js** is a devDependency bundled like culori, so the package keeps a single runtime dependency. Only `jpeg-js/lib/decoder.js` is imported, into its own chunk, which only `saiki from` loads.
