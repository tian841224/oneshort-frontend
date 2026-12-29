import '@fontsource/noto-sans-tc/400.css';
import '@fontsource/noto-sans-tc/700.css';
import './shared/ui/global.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { DiscordFailure } from './features/identity';
import type { BlockedRoom, LobbyFilters } from './features/party';
import { routeTree } from './routeTree.gen';
// 從 shared/api 的入口匯入，啟動時就建立 API client；缺少 VITE_API_BASE_URL 會在這裡直接報錯。
import { createQueryClient } from './shared/api';

const queryClient = createQueryClient();
const router = createRouter({
  routeTree,
  // 捲動的是主畫面而不是視窗。返回大廳時恢復原本的位置，開啟新頁面時回到頂端。
  scrollRestoration: true,
  scrollToTopSelectors: ['main'],
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
  interface HistoryState {
    guildGone?: boolean;
    /** 登入失敗原因只在站內轉頁時傳遞，不放網址，避免外部連結偽造訊息。 */
    discordFailure?: DiscordFailure;
    /** 手機大廳開啟中的房間預覽，重新整理或返回時沿用。 */
    partyPreview?: string;
    /** 從大廳進入房間時的篩選條件。有值代表上一筆瀏覽紀錄就是大廳。 */
    lobby?: LobbyFilters;
    /** 從參與紀錄進入房間。有值代表上一筆瀏覽紀錄就是參與紀錄。 */
    partyHistory?: boolean;
    /** 從登入頁或 Discord 返回原頁，不論是否登入成功。 */
    fromLogin?: boolean;
    /** 看不到而退回大廳的房間。大廳依原因顯示通知，或接著要求輸入密碼。 */
    partyBlocked?: BlockedRoom;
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
