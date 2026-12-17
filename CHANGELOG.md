# Changelog

## Unreleased

- **Search by kana.** `saiki さくら`, `サクラ` and half-width `ｻｸﾗ` find 桜, everywhere a name is accepted, including the picker. Matches start on a syllable, so `うす` finds 薄紅 (usubeni) but not 煤竹 (susutake). Custom colors with a kana name can also be found by romaji.
- **"Did you mean" for typos.** When nothing matches, `saiki sakurra` suggests Sakura. It still exits 1, and `--json` keeps `results` empty and lists the guesses under `suggestions`. Commands that need a color (`contrast whiet black`) stop with an error that names the closest matches; they never use a guess.
- Romaji spelled the usual way now matches exactly: `gunjo` finds 群青 (Gunjyo) and `choshun` finds 長春 (Cyohsyun).
- Library: `suggest()`.

## 0.3.1 (2026-12-17)

- **Nearest-color matches are now accurate.** The search compared too few candidates by ΔE2000, so asking for a single match returned the wrong color about 7.5% of the time (`#28151e` gave Sumi, ΔE 12.37, instead of very dark brown, ΔE 6.71). This also affected `--snap`, the names shown by `from` and `palette`, and default export names, so some of those results change.
- Transparent colors such as `#00000080` now print a warning that transparency is ignored. Before, `contrast` reported the opaque color's ratio without saying so.
- `saiki list | head` no longer crashes with an `EPIPE` error.
- Exported names never repeat: colors named `a`, `a` and `a-2` used to produce two `a-2` variables.
- `saiki from <image> --to css --json` now honors `--json`, like `export` does.

## 0.3.0 (2026-12-07)

- **Shell completions.** `saiki completion bash|zsh|fish|pwsh` prints a script that completes commands, flags and flag values (`--to`, `--scheme`, `--format`, `--fix`, `--collection`…) and image paths for `saiki from`. The scripts are generated from the CLI's own command list, so they never drift.
- **Two new export targets** for `export` and `from --to`: `tokens` writes W3C design tokens (DTCG 2025.10, sRGB components plus hex, under a `color` group), and `gpl` writes a GIMP palette that GIMP, Inkscape, Krita and Aseprite can load.
- Library: `exportColors()` takes the new targets and an optional `{ title }` for the palette name; `ExportEntry` gains an optional `hex`.
- Install from the GitHub release tarball; saiki isn't on the npm registry yet.

## 0.2.0 (2026-11-30)

- **English names for all 250 Japanese colors.** `saiki cherry blossom` finds 桜, and listings show `Sakura  桜 · Cherry blossom`. Exact English names still rank English-named collections first (`violet` → CSS).
- **`contrast --fix [target]`** suggests the closest color that passes AA (default), `aa-large`, `aaa`, any ratio, or an APCA level like `lc60`, keeping the hue. It also lists the closest named colors that pass. `--adjust bg` changes the background instead. `--copy` copies the fix.
- **`saiki cvd <colors…>`** simulates protanopia, deuteranopia, tritanopia (Machado et al. 2009) and achromatopsia, and flags pairs that become hard to tell apart (exit code 1 if any).
- **`saiki mix <a> <b>`** mixes in OKLab or OKLCH, with `--ratio` or `--steps` for a gradient.
- **`saiki from <image>`** extracts the dominant colors of a PNG or JPEG (weighted k-means in OKLab, deterministic) with shares and nearest names, `--snap`, and `--to css|scss|tailwind|json`. The JPEG decoder (jpeg-js, BSD-3-Clause) is bundled and loaded only by this command.
- Library: `fixContrast`, `parseContrastTarget`, `meetsTarget`, `passingNamed`, `mix`, `gradient`, `simulateCvd`, `cvdConflicts` and `extractPalette`.
- JSON output stays `"schema": 1`; new commands and the `fix` field on `contrast` add to it.
- Searching for a hue word (`purple`) now also matches Japanese colors whose English name contains it.

## 0.1.0 (2026-11-29)

First release.

- 1,347 named colors: Japanese traditional (250), CSS (148), xkcd (949), plus custom JSON collections.
- `find`, `near`, `info`, `contrast`, `palette`, `scale`, `random`, `list`, `collections`, `export` and the interactive `pick`.
- Smart default (`saiki <color|name>`), piped stdin, `--json` with `"schema": 1`, `--copy`, `--format`, `--lang`, `--collection`, `--limit`.
- Truecolor → 256 → 16 → plain output, with fallback colors picked by OKLab distance.
- Library API: `saiki` (bundled data) and `saiki/core` + `saiki/data/<id>` (tree-shakeable).
