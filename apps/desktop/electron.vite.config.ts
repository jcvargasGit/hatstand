import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

const here = import.meta.dirname;
const web = resolve(here, '../web');

export default defineConfig({
  main: { build: { outDir: 'out/main', rollupOptions: { input: { index: resolve(here, 'src/main/index.ts'), 'export-keys': resolve(here, 'src/export-keys/main.ts') } } } },
  preload: { build: { outDir: 'out/preload' } },
  renderer: {
    root: web,
    plugins: [react()],
    build: { outDir: resolve(here, 'out/renderer'), emptyOutDir: true, rollupOptions: { input: resolve(web, 'index.html') } },
  },
});
