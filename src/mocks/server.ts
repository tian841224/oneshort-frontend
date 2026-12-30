import { http, HttpResponse, type HttpResponseResolver } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach } from 'vitest';

const base = 'http://localhost:8080/api/v3';
const empty = { items: [], next_cursor: null };

/** 大廳的公開列表。帳號在隊的房間使用相同的網址，不由 respond 回應。 */
export function publicRooms(respond: HttpResponseResolver) {
  return http.get(base + '/parties', (info) =>
    new URL(info.request.url).searchParams.has('mine') ? undefined : respond(info),
  );
}

// 頂列與大廳一載入，或登入後就會讀取的資料。預設沒有內容，測試不必各自處理。
export const server = setupServer(
  http.get(base + '/stats/online', () => HttpResponse.json({ online_count: 0 })),
  http.get(base + '/stats/online-characters', () => HttpResponse.json(empty)),
  http.get(base + '/parties', () => HttpResponse.json(empty)),
  http.get(base + '/parties/:partyId/messages', () => HttpResponse.json(empty)),
  http.get(base + '/lobby/messages', () => HttpResponse.json(empty)),
  http.get(base + '/me/guilds', () => HttpResponse.json(empty)),
  http.get(base + '/guilds/:guildId/announcements', () => HttpResponse.json(empty)),
  http.get(base + '/guilds/:guildId/messages', () => HttpResponse.json(empty)),
  http.get(base + '/catalog/job-classes', () => HttpResponse.json(empty)),
  http.get(base + '/me/notifications', () => HttpResponse.json(empty)),
  http.get(base + '/me/notifications/unread-count', () => HttpResponse.json({ unread_count: 0 })),
);

server.listen({ onUnhandledFrame: 'error' });
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});
