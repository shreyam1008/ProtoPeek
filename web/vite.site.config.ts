import path from 'node:path';
import { mergeConfig } from 'vite';

import { sharedViteConfig } from './vite.shared.ts';

export default mergeConfig(sharedViteConfig(), {
  appType: 'spa',
  base: '/',
  root: path.resolve(import.meta.dirname, 'site'),
  build: {
    emptyOutDir: true,
    outDir: path.resolve(import.meta.dirname, '..', 'docs'),
  },
});
