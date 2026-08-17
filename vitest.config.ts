import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    testTimeout: 10_000,
    hookTimeout: 10_000,
  },
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
});
