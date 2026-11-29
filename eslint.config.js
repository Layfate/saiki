import antfu from '@antfu/eslint-config'

export default antfu({
  ignores: [
    'src/data/jp.ts',
    'src/data/css.ts',
    'src/data/xkcd.ts',
    'data/**',
    '**/*.md',
    'test/**/__snapshots__/**',
  ],
})
