import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach } from 'vitest';

const base = 'http://localhost:8080/api/v3';
const empty = { items: [], next_cursor: null };

// 頂列與大廳一載入，或登入後就會讀取的資料。預設沒有內容，測試不必各自處理。
export const server = setupServer(
  http.get(base + '/stats/online', () => HttpResponse.json({ online_count: 0 })),
  http.get(base + '/parties', () => HttpResponse.json(empty)),
  http.get(base + '/lobby/messages', () => HttpResponse.json(empty)),
  http.get(base + '/catalog/job-classes', () => HttpResponse.json(empty)),
  http.get(base + '/me/notifications', () => HttpResponse.json(empty)),
);

server.listen({ onUnhandledFrame: 'error' });
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});
