import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiBaseUrlFrom,
  asBackgroundWrite,
  asUserAction,
  createApiClient,
  withoutSessionEvents,
} from './client';
import { ApiError, NetworkError } from './errors';
import { errorMessage } from './messages';
import {
  createSessionEvents,
  notifySessionChanged,
  onSessionEvent,
  type SessionEmitter,
  type SessionReason,
} from './session-events';

const baseUrl = 'http://localhost:8080/api/v3';

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

// 後端的錯誤回應一律是 application/problem+json。
function problem(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

function sessionRequired() {
  return problem(401, {
    type: 'about:blank',
    title: 'Unauthorized',
    status: 401,
    code: 'ACCESS_SESSION_REQUIRED',
    detail: '需要登入',
  });
}

function setup(respond: (request: Request) => Response | Promise<Response>) {
  const requests: Request[] = [];
  const fetchFn = vi.fn((request: Request) => {
    requests.push(request);
    return Promise.resolve(respond(request));
  });
  const emit = vi.fn<SessionEmitter>();
  const client = createApiClient({ baseUrl, fetch: fetchFn, emitSession: emit });
  return { client, requests, emit };
}

describe('createApiClient', () => {
  it('以 baseUrl 組出網址並帶上 cookie', async () => {
    const { client, requests } = setup(() => json(200, { items: [], next_cursor: null }));

    await client.GET('/parties', { params: { query: {} } });

    expect(requests[0]?.url).toBe(`${baseUrl}/parties`);
    expect(requests[0]?.credentials).toBe('include');
  });

  it('成功時回傳資料', async () => {
    const { client } = setup(() => json(200, { count: 3 }));

    const { data } = await client.GET('/me/notifications/unread-count');

    expect(data).toEqual({ count: 3 });
  });

  it('寫入時把 Idempotency-Key 放進標頭', async () => {
    const { client, requests } = setup(() => new Response(null, { status: 204 }));

    await client.POST('/parties/{partyId}/liveness', {
      params: {
        path: { partyId: '0b9c6b8e-1f7b-4c5d-9a3e-2b8d7c6e5f4a' },
        header: { 'Idempotency-Key': '00000000-0000-4000-8000-000000000001' },
      },
    });

    expect(requests[0]?.headers.get('Idempotency-Key')).toBe(
      '00000000-0000-4000-8000-000000000001',
    );
  });

  it('非 2xx 回應丟出 ApiError', async () => {
    const { client } = setup(() =>
      problem(404, {
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        code: 'PARTY_NOT_FOUND',
        detail: '找不到隊伍',
      }),
    );

    await expect(
      client.GET('/parties/{partyId}', {
        params: { path: { partyId: '0b9c6b8e-1f7b-4c5d-9a3e-2b8d7c6e5f4a' } },
      }),
    ).rejects.toMatchObject({ status: 404, code: 'PARTY_NOT_FOUND' });
  });

  it('網路失敗丟出 NetworkError', async () => {
    const { client } = setup(() => {
      throw new TypeError('Failed to fetch');
    });

    await expect(client.GET('/me/notifications/unread-count')).rejects.toBeInstanceOf(NetworkError);
  });

  it('請求被取消時保留原本的 AbortError', async () => {
    const { client } = setup(() => {
      throw new DOMException('aborted', 'AbortError');
    });

    await expect(client.GET('/me/notifications/unread-count')).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('session 事件分類', () => {
  it('回應帶 X-Oneshort-Session: changed 時發出 changed 並廣播', async () => {
    const { client, emit } = setup(() => json(200, {}, { 'X-Oneshort-Session': 'changed' }));

    await client.POST('/auth/logout');

    expect(emit).toHaveBeenCalledExactlyOnceWith('changed', { broadcast: true });
  });

  it('讀取回 401 ACCESS_SESSION_REQUIRED 時發出 changed，不廣播', async () => {
    const { client, emit } = setup(sessionRequired);

    await expect(client.GET('/me/notifications/unread-count')).rejects.toBeInstanceOf(ApiError);

    expect(emit).toHaveBeenCalledExactlyOnceWith('changed');
  });

  it('使用者觸發的寫入回 401 ACCESS_SESSION_REQUIRED 時發出 expired', async () => {
    const { client, emit } = setup(sessionRequired);

    await expect(client.POST('/auth/logout')).rejects.toBeInstanceOf(ApiError);

    expect(emit).toHaveBeenCalledExactlyOnceWith('expired');
  });

  it('使用者直接觸發的 GET 回 401 ACCESS_SESSION_REQUIRED 時發出 expired', async () => {
    const { client, emit } = setup(sessionRequired);

    await expect(
      client.GET('/auth/discord/authorize', {
        params: { query: { intent: 'link' } },
        middleware: [asUserAction],
      }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(emit).toHaveBeenCalledExactlyOnceWith('expired');
  });

  it('背景寫入回 401 ACCESS_SESSION_REQUIRED 時改發 changed', async () => {
    const { client, emit } = setup(sessionRequired);

    await expect(
      client.POST('/auth/logout', { middleware: [asBackgroundWrite] }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(emit).toHaveBeenCalledExactlyOnceWith('changed');
  });

  it('401 但錯誤碼不同時不發事件', async () => {
    const { client, emit } = setup(() =>
      problem(401, {
        type: 'about:blank',
        title: 'Unauthorized',
        status: 401,
        code: 'IDENTITY_INVALID_CREDENTIALS',
        detail: '登入帳號或 PIN 錯誤',
      }),
    );

    await expect(
      client.POST('/auth/quick-login', {
        body: { account_name: 'ABCD', pin: '1234', intent: 'login' },
      }),
    ).rejects.toMatchObject({ code: 'IDENTITY_INVALID_CREDENTIALS' });

    expect(emit).not.toHaveBeenCalled();
  });

  it.each([
    ['使用者觸發的寫入', 'user', true],
    ['背景寫入', 'background', false],
    ['讀取', 'read', false],
  ] as const)(
    '%s回 403 ACCESS_MEMBER_REQUIRED 時，由使用者觸發才引導登入',
    async (_, by, asked) => {
      const { client, emit } = setup(() =>
        problem(403, {
          type: 'about:blank',
          title: 'Forbidden',
          status: 403,
          code: 'ACCESS_MEMBER_REQUIRED',
          detail: '需要會員身分',
        }),
      );

      await expect(
        by === 'read'
          ? client.GET('/me/notifications/unread-count')
          : client.POST('/auth/logout', by === 'user' ? {} : { middleware: [asBackgroundWrite] }),
      ).rejects.toMatchObject({ code: 'ACCESS_MEMBER_REQUIRED' });

      expect(emit.mock.calls).toEqual(asked ? [['member-required']] : []);
    },
  );

  it('使用者觸發的寫入回 403 ACCESS_FORBIDDEN 時不發事件', async () => {
    const { client, emit } = setup(() =>
      problem(403, {
        type: 'about:blank',
        title: 'Forbidden',
        status: 403,
        code: 'ACCESS_FORBIDDEN',
        detail: '沒有權限',
      }),
    );

    await expect(client.POST('/auth/logout')).rejects.toBeInstanceOf(ApiError);

    expect(emit).not.toHaveBeenCalled();
  });

  it('關閉 session 事件的請求回 401 時不發事件', async () => {
    const { client, emit } = setup(sessionRequired);

    await expect(client.GET('/me', { middleware: [withoutSessionEvents] })).rejects.toMatchObject({
      status: 401,
    });

    expect(emit).not.toHaveBeenCalled();
  });

  it('關閉 session 事件不影響後續的一般請求', async () => {
    const { client, emit } = setup(sessionRequired);

    await expect(client.GET('/me', { middleware: [withoutSessionEvents] })).rejects.toBeInstanceOf(
      ApiError,
    );
    await expect(client.GET('/me/notifications/unread-count')).rejects.toBeInstanceOf(ApiError);

    expect(emit).toHaveBeenCalledExactlyOnceWith('changed');
  });
});

describe('apiBaseUrlFrom', () => {
  it('回傳設定的後端網址', () => {
    expect(apiBaseUrlFrom({ VITE_API_BASE_URL: baseUrl })).toBe(baseUrl);
  });

  it('沒有設定時直接報錯', () => {
    expect(() => apiBaseUrlFrom({})).toThrow('VITE_API_BASE_URL');
    expect(() => apiBaseUrlFrom({ VITE_API_BASE_URL: '' })).toThrow('VITE_API_BASE_URL');
  });
});

function otherUnauthorized() {
  return problem(401, {
    type: 'about:blank',
    title: 'Unauthorized',
    status: 401,
    code: 'ACCESS_FORBIDDEN',
    detail: '沒有權限',
  });
}

describe('401 但錯誤碼不是 ACCESS_SESSION_REQUIRED', () => {
  it('讀取時不發事件', async () => {
    const { client, emit } = setup(otherUnauthorized);

    await expect(client.GET('/me/notifications/unread-count')).rejects.toBeInstanceOf(ApiError);

    expect(emit).not.toHaveBeenCalled();
  });

  it('背景寫入時不發事件', async () => {
    const { client, emit } = setup(otherUnauthorized);

    await expect(
      client.POST('/auth/logout', { middleware: [asBackgroundWrite] }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(emit).not.toHaveBeenCalled();
  });
});

describe('client 與 session 事件串接', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('三個讀取同時回 401 ACCESS_SESSION_REQUIRED 只通知一次 changed', async () => {
    vi.useFakeTimers();
    const events = createSessionEvents({ createChannel: () => null, windowMs: 100 });
    const received: SessionReason[] = [];
    events.subscribe((reason) => received.push(reason));
    const client = createApiClient({
      baseUrl,
      fetch: () => Promise.resolve(sessionRequired()),
      emitSession: events.emit,
    });

    await Promise.allSettled([
      client.GET('/me/notifications/unread-count'),
      client.GET('/me/notifications', { params: { query: {} } }),
      client.GET('/parties', { params: { query: {} } }),
    ]);
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['changed']);
  });

  it('503 回 HTML 時顯示伺服器暫時無法處理', async () => {
    const { client } = setup(
      () => new Response('<html>Service Unavailable</html>', { status: 503 }),
    );

    const error: unknown = await client
      .GET('/me/notifications/unread-count')
      .catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 503, code: null });
    expect(errorMessage(error)).toBe('伺服器暫時無法處理，請稍後再試');
  });

  it('notifySessionChanged（WebSocket 4401）通知 changed', () => {
    vi.useFakeTimers();
    const received: SessionReason[] = [];
    const unsubscribe = onSessionEvent((reason) => received.push(reason));

    notifySessionChanged();
    vi.advanceTimersByTime(100);
    unsubscribe();

    expect(received).toEqual(['changed']);
  });
});
