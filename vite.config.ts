import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: 'index.html',
        side: 'side.html',
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
