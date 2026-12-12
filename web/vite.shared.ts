import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { normalizeHTMLInput } from './vite.html.ts';

export function sharedViteConfig() {
  return defineConfig({
    plugins: [
      normalizeHTMLInput,
      react(),
      tailwindcss(),
      {
        name: 'remove-css-crossorigin',
        transformIndexHtml(html) {
          return html
            .replace(/\r\n?/g, '\n')
            .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, 'src'),
      },
    },
  });
}
