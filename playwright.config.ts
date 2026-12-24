import { defineConfig, devices } from '@playwright/test';
import { localConnection } from './scripts/local-https';

const { frontend: baseURL, backend, websocket } = localConnection(process.env);
const ci = process.env.CI === 'true';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: ci,
  // 後端對匿名讀取依 IP 限制每分鐘 100 次，所有測試共用，同時執行會用完額度而收到 429。
  workers: 1,
  retries: ci ? 1 : 0,
  failOnFlakyTests: ci,
  reporter: ci ? [['line'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 } },
    },
    { name: 'android', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
    { name: 'iphone', use: { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'vite build --config e2e/vite.config.ts && vite preview --config e2e/vite.config.ts',
    url: baseURL,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    env: {
      VITE_API_BASE_URL: backend + '/api/v3',
      VITE_WS_URL: websocket + '/ws',
    },
  },
});
