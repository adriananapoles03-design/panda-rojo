import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  // Rutas relativas: la app funciona en la raíz o en una subcarpeta (GitHub Pages).
  base: './',
  build: { target: 'es2020', cssCodeSplit: false },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
