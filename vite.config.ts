/// <reference types="vitest/config" />
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { ConfigEnv, UserConfig } from 'vite';
import { externalTlsFile, localConnection } from './scripts/local-https.ts';
import vercel from './vercel.json' with { type: 'json' };

const productionCsp =
  vercel.headers
    .find((rule) => rule.has)
    ?.headers.find((header) => header.key === 'Content-Security-Policy')?.value ?? '';
if (!productionCsp) throw new Error('找不到正式環境 CSP');

// 後端只允許 localhost:3000，dev 與 preview 的連接埠被占用時直接失敗。
const port = 3000;
const featureRules = 'src/features/*/rules.ts';
const sharedLogic = 'src/shared/{api,realtime,text,time,i18n}/**/*.ts';

export function localPolicy() {
  const { backend, websocket } = localConnection(process.env);
  return productionCsp
    .replaceAll('https://oneshort-api.tian1224.com', backend)
    .replaceAll('wss://oneshort-api.tian1224.com', websocket);
}

export default function app({ command, mode, isPreview }: ConfigEnv) {
  const local = command === 'serve' && mode !== 'test' ? localConnection(process.env) : undefined;
  const https = local?.tls
    ? {
        cert: externalTlsFile(local.tls.cert),
        key: externalTlsFile(local.tls.key),
      }
    : undefined;
  return {
    // 路由外掛必須在 react 外掛之前，autoCodeSplitting 才能拆出各路由的程式。
    // 路由產生設定放在 tsr.config.json，讓 pnpm contract:check 用同一份設定比對路由樹。
    plugins: [tanstackRouter(), react(), tailwindcss()],
    // 短字型子集若內嵌成 data URL，正式環境的 font-src 'self' 會阻擋。
    build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
    server: { port, strictPort: true, https },
    preview: {
      port,
      strictPort: true,
      https,
      headers: { 'Content-Security-Policy': https ? localPolicy() : productionCsp },
    },
    define:
      local?.tls && !isPreview
        ? {
            'import.meta.env.VITE_API_BASE_URL': JSON.stringify(local.backend + '/api/v3'),
            'import.meta.env.VITE_WS_URL': JSON.stringify(local.websocket + '/ws'),
          }
        : undefined,
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
      coverage: {
        provider: 'v8',
        reporter: ['text'],
        include: [featureRules, sharedLogic],
        exclude: ['**/*.test.ts', '**/*.d.ts'],
        thresholds: {
          [featureRules]: { branches: 100 },
          [sharedLogic]: { lines: 90 },
        },
      },
      setupFiles: ['src/test-setup.ts'],
      // 讓匯入 shared 入口的測試能建立 client；測試使用假的 fetch 與 WebSocket，不會真的連到這些網址。
      env: {
        VITE_API_BASE_URL: 'http://localhost:8080/api/v3',
        VITE_WS_URL: 'ws://localhost:8080/ws',
      },
    },
  } satisfies UserConfig;
}
