import { http, HttpResponse } from 'msw';
import { vi } from 'vitest';
import type { components } from '../../contract/openapi.gen';
import { server } from '../../mocks/server';
import { base } from '../identity/fixtures';
import type { ChatMessage } from './rules';

type Notice = components['schemas']['MessagingNotificationItem'];
type Reply = Response | Promise<Response>;

export const historyUrl = 'http://localhost:8080/api/v3/lobby/messages';

/** 其他人在大廳說的話。時間為 2026-12-24 臺灣時間 20:46。 */
export function said(id: number, body: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    message_id: String(id),
    body,
    created_at: '2026-12-24T12:46:00Z',
    sender: {
      id: '01a23ecd-aaaa-7000-8000-000000000001',
      name: '白桃氣泡',
      player_code: null,
      job_class_id: 0,
      level: 141,
    },
    mention: null,
    ...overrides,
  };
}

/** 未讀的通知，data 只寫測試用得到的欄位。時間為 2026-12-24 臺灣時間 20:48。 */
export function notice<T extends Notice['type']>(
  number: number,
  type: T,
  data: Partial<Extract<Notice, { type: T }>['data']> = {},
  overrides: Partial<Pick<Notice, 'actor' | 'read_at' | 'created_at'>> = {},
) {
  return {
    id: `01a23ecd-4444-7000-8000-${String(number).padStart(12, '0')}`,
    type,
    data,
    actor: null,
    read_at: null,
    created_at: '2026-12-24T12:48:00Z',
    ...overrides,
  } as unknown as Notice;
}

/** 觸發通知的角色。 */
export function actor(name: string): Notice['actor'] {
  return {
    id: '01a23ecd-aaaa-7000-8000-000000000001',
    name,
    player_code: null,
    job_class_id: 0,
    level: 145,
  };
}

/** 後端的通知，每頁 pageSize 則。之後改變 state 就是後端的內容改變，個別測試以 mockImplementationOnce 改成失敗。 */
export function serveNotifications(...items: Notice[]) {
  const state = {
    items,
    pageSize: 20,
    /** 與清單不一致的未讀數，沒有時依清單計算。 */
    unread: undefined as number | undefined,
  };
  const done = () => new HttpResponse(null, { status: 204 });
  function markRead(match: (item: Notice) => boolean) {
    const read_at = new Date().toISOString();
    state.items = state.items.map((item) =>
      match(item) && !item.read_at ? { ...item, read_at } : item,
    );
  }
  const list = vi.fn<(cursor: string | null) => Reply>((cursor) => {
    const start = Number(cursor ?? 0);
    const end = start + state.pageSize;
    return HttpResponse.json({
      items: state.items.slice(start, end),
      next_cursor: end < state.items.length ? String(end) : null,
    });
  });
  const count = vi.fn<() => Reply>(() =>
    HttpResponse.json({
      unread_count: state.unread ?? state.items.filter(({ read_at }) => !read_at).length,
    }),
  );
  const read = vi.fn<(id: string, key: string | null) => Reply>((id) => {
    markRead((item) => item.id === id);
    return HttpResponse.json(state.items.find((item) => item.id === id));
  });
  const readAll = vi.fn<(key: string | null) => Reply>(() => {
    markRead(() => true);
    return HttpResponse.json({ updated_count: state.items.length });
  });
  const clear = vi.fn<(query: string, key: string | null) => Reply>(() => {
    state.items = state.items.filter(({ read_at }) => !read_at);
    return done();
  });
  const url = base + '/me/notifications';
  const key = (request: Request) => request.headers.get('Idempotency-Key');
  server.use(
    http.get(url + '/unread-count', () => count()),
    http.get(url, ({ request }) => {
      const query = new URL(request.url).searchParams;
      // 閒置提醒另外讀取一整頁，不算通知中心的讀取。
      return query.has('limit')
        ? HttpResponse.json({ items: state.items, next_cursor: null })
        : list(query.get('cursor'));
    }),
    http.patch(url + '/:id', ({ params, request }) => read(String(params.id), key(request))),
    http.patch(url, ({ request }) => readAll(key(request))),
    http.delete(url, ({ request }) => clear(new URL(request.url).search.slice(1), key(request))),
  );
  return { state, list, count, read, readAll, clear };
}
