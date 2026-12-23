import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  build: { target: 'es2020', cssCodeSplit: false },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
