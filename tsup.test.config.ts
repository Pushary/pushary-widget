import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/*.test.ts'],
  outDir: 'dist-test',
  format: ['esm'],
  external: ['happy-dom'],
  removeNodeProtocol: false,
  clean: true,
})
