import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  entry: {
    'index': 'src/index.ts',
    'core': 'src/core/index.ts',
    'cli': 'src/cli/index.ts',
    'data/jp': 'src/data/jp.ts',
    'data/css': 'src/data/css.ts',
    'data/xkcd': 'src/data/xkcd.ts',
  },
  format: 'esm',
  platform: 'node',
  target: 'node20',
  fixedExtension: true,
  dts: true,
  clean: true,
  define: {
    __VERSION__: JSON.stringify(version),
  },
})
