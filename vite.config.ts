import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  // Use root-relative assets in dev, but emit relative asset URLs for the
  // built static site so serving dist/ directly works in local static servers
  // and when the bundle is hosted from a subdirectory.
  base: command === 'serve' ? '/' : './',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './vitest.setup.ts',
    css: true
  }
}));
