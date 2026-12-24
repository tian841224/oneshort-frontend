import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach } from 'vitest';

// 頂列在每個頁面都讀取在線人數。預設回 0（不顯示），測試不必各自處理。
export const server = setupServer(
  http.get('http://localhost:8080/api/v3/stats/online', () =>
    HttpResponse.json({ online_count: 0 }),
  ),
);

server.listen({ onUnhandledFrame: 'error' });
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});
