/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin';

// tsconfig의 baseUrl(src)로 쓰는 절대 경로 import ('components/...', 'store' 등)를 그대로 해석한다
const srcDirs = ['components', 'constants', 'contexts', 'hooks', 'pages', 'services', 'store', 'styles', 'utils'];

export default defineConfig({
  plugins: [react(), vanillaExtractPlugin()],
  // Vercel 대시보드의 기존 환경변수 이름(REACT_APP_*)을 그대로 쓴다
  envPrefix: 'REACT_APP_',
  resolve: {
    alias: srcDirs.map((dir) => ({
      find: new RegExp(`^${dir}(?=/|$)`),
      replacement: path.resolve(import.meta.dirname, 'src', dir),
    })),
  },
  server: {
    port: Number(process.env.PORT) || 4200,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  build: {
    outDir: 'build',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.ts',
  },
});
