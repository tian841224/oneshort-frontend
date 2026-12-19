/// <reference types="vitest/config" />
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 後端本機設定只允許 http://localhost:3000 來源，dev 與 preview 都固定這個 port，被占用時直接失敗。
const port = 3000;

export default defineConfig({
  // 路由外掛必須在 react 外掛之前，autoCodeSplitting 才能拆出各路由的程式。
  // 測試檔與被測的路由檔放同目錄，不能被當成路由。
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routeFileIgnorePattern: '\\.test\\.tsx?$',
    }),
    react(),
  ],
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
  },
});
