import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * O GitHub Pages publica a raiz da branch main. Por isso o HTML de origem fica em web/
 * e o build grava index.html e assets/ na raiz do repositório.
 */
export default defineConfig({
  root: `${root}web`,
  base: './',
  resolve: { alias: { '/src': `${root}src` } },
  server: { fs: { allow: [root] } },
  build: { outDir: root, emptyOutDir: false, assetsDir: 'assets', chunkSizeWarningLimit: 2000 },
  plugins: [
    { name: 'limpa-assets', apply: 'build', buildStart: () => rmSync(`${root}assets`, { recursive: true, force: true }) },
  ],
});
