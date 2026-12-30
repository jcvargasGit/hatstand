import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = process.env.HATSTAND_SERVER_URL ?? 'http://127.0.0.1:4317';

export default defineConfig({
  plugins: [react()],
  // The icon stays a file, named by its content, instead of going inside the page.
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: (file) => (file.endsWith('icon.svg') ? false : undefined) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': { target: server, ws: true }, '/docs': { target: server } } },
});
