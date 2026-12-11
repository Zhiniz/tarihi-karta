import { defineConfig } from 'vite';

// base './' — сайт работает и на GitHub Pages (https://<user>.github.io/<repo>/), и из папки dist без сервера.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', sourcemap: false },
});
