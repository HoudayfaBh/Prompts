import { defineConfig } from 'vite';

export default defineConfig({
  server: { host: true, port: 5176 },
  preview: { port: 5176 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
});
