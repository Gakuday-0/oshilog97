import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Capacitor は dist/ を読み込む。相対パスにしておくと file:// やサブパスでも動く。
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: true },
  server: { host: true, port: 5173 },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'],
  },
});
