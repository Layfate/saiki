# Changelog

## 0.1.0 (2026-11-29)

First release.

- 1,347 named colors: Japanese traditional (250), CSS (148), xkcd (949), plus custom JSON collections.
- `find`, `near`, `info`, `contrast`, `palette`, `scale`, `random`, `list`, `collections`, `export` and the interactive `pick`.
- Smart default (`saiki <color|name>`), piped stdin, `--json` with `"schema": 1`, `--copy`, `--format`, `--lang`, `--collection`, `--limit`.
- Truecolor → 256 → 16 → plain output, with fallback colors picked by OKLab distance.
- Library API: `saiki` (bundled data) and `saiki/core` + `saiki/data/<id>` (tree-shakeable).
