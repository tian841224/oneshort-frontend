import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from '../../contract/openapi.gen';
import { NetworkError, toApiError } from './errors';
import type { SessionEmitter } from './session-events';

type SessionMode = 'none' | 'background' | 'user';

// 單一請求的 session 處理方式，以 openapi-fetch 每個請求的 id 對應；請求結束就移除。
const sessionModes = new Map<string, SessionMode>();

function sessionModeMiddleware(mode: SessionMode): Middleware {
  return {
    onRequest({ id }) {
      sessionModes.set(id, mode);
    },
  };
}

/** `GET /me` 沒有 session 時本來就回 401，這類請求不發 session 事件。 */
export const withoutSessionEvents = sessionModeMiddleware('none');
/** 不是使用者直接觸發的寫入：401 時只讓身分重讀，不開登入對話框。 */
export const asBackgroundWrite = sessionModeMiddleware('background');
/** 由使用者直接觸發的 GET：401 時和寫入一樣開啟登入對話框。 */
export const asUserAction = sessionModeMiddleware('user');

function takeSessionMode(id: string): SessionMode | undefined {
  const mode = sessionModes.get(id);
  sessionModes.delete(id);
  return mode;
}

function responseMiddleware(emitSession: SessionEmitter): Middleware {
  return {
    async onResponse({ request, response, id }) {
      const mode = takeSessionMode(id);
      if (response.headers.get('X-Oneshort-Session') === 'changed' && mode !== 'none') {
        emitSession('changed', { broadcast: true });
      }
      if (response.ok) {
        return undefined;
      }
      const error = await toApiError(response);
      const byUser = mode ? mode === 'user' : request.method !== 'GET';
      if (error.status === 401 && error.code === 'ACCESS_SESSION_REQUIRED' && mode !== 'none') {
        emitSession(byUser ? 'expired' : 'changed');
      } else if (error.status === 403 && error.code === 'ACCESS_MEMBER_REQUIRED' && byUser) {
        emitSession('member-required');
      }
      throw error;
    },
    onError({ error, id }) {
      takeSessionMode(id);
      // 請求被取消（例如查詢已不需要）不是網路問題，保留原錯誤讓 TanStack Query 辨識。
      if (error instanceof DOMException && error.name === 'AbortError') {
        return undefined;
      }
      return new NetworkError(error);
    },
  };
}

export function createApiClient({
  baseUrl,
  fetch,
  emitSession,
}: {
  baseUrl: string;
  fetch?: (request: Request) => Promise<Response>;
  emitSession: SessionEmitter;
}) {
  const client = createClient<paths>({
    baseUrl,
    credentials: 'include',
    ...(fetch ? { fetch } : {}),
  });
  client.use(responseMiddleware(emitSession));
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;

export async function readStaticFile(src: string) {
  const url = new URL(src, location.origin);
  if (url.origin !== location.origin) throw new Error('靜態檔案必須與網站同源');
  const response = await fetch(url, {
    mode: 'same-origin',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('無法讀取靜態檔案');
  return new Uint8Array(await response.arrayBuffer());
}

/** 後端網址只來自建置時的公開環境變數；沒設定時直接報錯，不退回同源，避免請求打到錯的地方。 */
export function apiBaseUrlFrom(env: { VITE_API_BASE_URL?: string }): string {
  const baseUrl = env.VITE_API_BASE_URL;
  if (!baseUrl) {
    throw new Error('缺少 VITE_API_BASE_URL：請依 .env.example 設定後端網址');
  }
  return baseUrl;
}
