import '@fontsource/noto-sans-tc/400.css';
import '@fontsource/noto-sans-tc/700.css';
import './shared/ui/global.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { DiscordFailure } from './features/identity';
import { routeTree } from './routeTree.gen';
// 從 shared/api 的入口匯入，啟動時就建立 API client；缺少 VITE_API_BASE_URL 會在這裡直接報錯。
import { createQueryClient } from './shared/api';

const queryClient = createQueryClient();
const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
  interface HistoryState {
    /** 登入失敗原因只在站內轉頁時傳遞，不放網址，避免外部連結偽造訊息。 */
    discordFailure?: DiscordFailure;
    /** 手機大廳開啟中的房間預覽，重新整理或返回時沿用。 */
    partyPreview?: string;
  }
}

const rootElement = document.getElementById('app');
if (!rootElement) {
  throw new Error('index.html 缺少 #app 掛載點');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
