import { defineConfig } from 'vite';

export default defineConfig({
  server: { host: true, port: 5179 },
  preview: { port: 5179 },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
