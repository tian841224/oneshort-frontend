/// <reference types="vitest/config" />
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 後端本機設定只允許 http://localhost:3000 來源，dev 與 preview 都固定這個 port，被占用時直接失敗。
const port = 3000;

export default defineConfig({
  // 路由外掛必須在 react 外掛之前，autoCodeSplitting 才能拆出各路由的程式。
  // 路由產生設定放在 tsr.config.json，讓 pnpm contract:check 用同一份設定比對路由樹。
  plugins: [tanstackRouter(), react()],
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
  },
});
