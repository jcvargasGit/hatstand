import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';

const here = import.meta.dirname;
// The only page of the window, for when there is no server. The rest is the web app, and the server gives it.
const offline = resolve(here, 'src/offline');

export default defineConfig({
  main: { build: { outDir: 'out/main', rollupOptions: { input: { index: resolve(here, 'src/main/index.ts'), 'export-keys': resolve(here, 'src/export-keys/main.ts') } } } },
  preload: { build: { outDir: 'out/preload' } },
  renderer: { root: offline, base: './', build: { outDir: resolve(here, 'out/renderer'), emptyOutDir: true, rollupOptions: { input: resolve(offline, 'index.html') } } },
});
