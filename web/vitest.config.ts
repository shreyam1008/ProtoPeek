import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    maxWorkers: process.env.CI ? 4 : 2,
    globals: true,
    include: ['web/src/**/*.test.{ts,tsx}'],
    setupFiles: [path.resolve(import.meta.dirname, 'src', 'test', 'setup.ts')],
  },
});
