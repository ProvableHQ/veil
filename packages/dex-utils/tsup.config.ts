import { defineConfig } from 'tsup'

// One entry per domain folder; each is published as its own subpath export.
export default defineConfig({ entry: { 'xstock/index': 'src/xstock/index.ts' }, format: ['esm'], dts: true, clean: true, sourcemap: true })
