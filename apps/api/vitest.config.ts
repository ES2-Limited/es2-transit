import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Vitest's default compiler (esbuild) drops the decorator metadata NestJS injects by.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
