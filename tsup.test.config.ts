import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/mount.test.ts'],
  outDir: 'dist-test',
  format: ['esm'],
  external: ['happy-dom'],
  removeNodeProtocol: false,
  clean: true,
})
