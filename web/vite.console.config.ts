import { readFileSync } from 'node:fs';
import path from 'node:path';
import { mergeConfig, type Plugin } from 'vite';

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
  plugins: [
    {
      name: 'local-release-notes',
      generateBundle() {
        // Package the current source and latest release for offline CLI and UI use.
        const file = path.resolve(import.meta.dirname, '..', 'CHANGELOG.md');
        this.addWatchFile(file);
        const sections = readFileSync(file, 'utf8').replaceAll('\r\n', '\n').split(/^## /m);
        this.emitFile({
          type: 'asset',
          fileName: 'changelog.md',
          source: sections
            .slice(1, 3)
            .map((section) => `## ${section.trim()}\n`)
            .join('\n'),
        });
      },
    } satisfies Plugin,
  ],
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
