import { defineConfig } from 'vite';
import app from '../vite.config.ts';

// 測試頁與正式首頁共用建置及 CSP，測試產物不進部署目錄。
export default defineConfig({
  ...app,
  build: {
    ...app.build,
    outDir: 'node_modules/.cache/oneshort-ui',
    rolldownOptions: { input: ['index.html', 'e2e/dialog.html'] },
  },
});
