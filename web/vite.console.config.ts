import path from 'node:path';
import { mergeConfig } from 'vite';

import {
  consolePreloadDependencies,
  isConsoleCoreModule,
  isSharedLucideIconModule,
  isWorkspaceIconModule,
} from './vite.console-chunks.ts';
import { sharedViteConfig } from './vite.shared.ts';

export default mergeConfig(sharedViteConfig(), {
  appType: 'spa',
  base: './',
  root: path.resolve(import.meta.dirname, 'console'),
  build: {
    emptyOutDir: true,
    // Supported desktop browsers preload modules natively. Keep the preload hints, but do not
    // ship Vite's compatibility runtime on every start.
    modulePreload: {
      polyfill: false,
      resolveDependencies: consolePreloadDependencies,
    },
    outDir: path.resolve(import.meta.dirname, '..', 'internal', 'resources', 'app', 'dist'),
    rolldownOptions: {
      // Keep independently loaded setup packs, plans and inventories in their named chunks.
      experimental: { chunkOptimization: { avoidRedundantChunkLoads: false } },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'console-core',
              test: isConsoleCoreModule,
              priority: 2,
            },
            {
              name: 'console-icons',
              test: isSharedLucideIconModule,
              priority: 1,
            },
            {
              name: 'workspace-icons',
              test: isWorkspaceIconModule,
              priority: 1,
            },
          ],
        },
      },
    },
  },
});
