import { describe, expect, it } from 'vitest';
import { ApiError, isRetryable, NetworkError, toApiError } from './errors';

function problem(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  });
}

describe('toApiError', () => {
  it('把 problem+json 轉成 ApiError 並保留欄位錯誤與 request_id', async () => {
    const error = await toApiError(
      problem(422, {
        type: 'about:blank',
        title: 'Unprocessable Entity',
        status: 422,
        code: 'REQUEST_VALIDATION_FAILED',
        detail: '輸入資料不正確',
        request_id: 'req-1',
        errors: [{ field: 'title', code: 'too_long', message: '最多 64 字' }],
      }),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(422);
    expect(error.code).toBe('REQUEST_VALIDATION_FAILED');
    expect(error.detail).toBe('輸入資料不正確');
    expect(error.requestId).toBe('req-1');
    expect(error.errors).toEqual([{ field: 'title', code: 'too_long', message: '最多 64 字' }]);
    expect(error.retryAfterSeconds).toBeNull();
  });

  it('429 讀出 Retry-After 的秒數', async () => {
    const error = await toApiError(
      problem(
        429,
        {
          type: 'about:blank',
          title: 'Too Many Requests',
          status: 429,
          code: 'REQUEST_RATE_LIMITED',
          detail: '太頻繁',
        },
        { 'Retry-After': '30' },
      ),
    );

    expect(error.retryAfterSeconds).toBe(30);
  });

  it('讀出 Idempotent-Replayed 標頭', async () => {
    const replayed = await toApiError(
      problem(
        503,
        {
          type: 'about:blank',
          title: 'Service Unavailable',
          status: 503,
          code: 'SYSTEM_SHUTTING_DOWN',
          detail: '更新中',
        },
        { 'Idempotent-Replayed': 'true' },
      ),
    );
    const fresh = await toApiError(
      problem(503, {
        type: 'about:blank',
        title: 'Service Unavailable',
        status: 503,
        code: 'SYSTEM_SHUTTING_DOWN',
        detail: '更新中',
      }),
    );

    expect(replayed.replayed).toBe(true);
    expect(fresh.replayed).toBe(false);
  });

  it('Retry-After 不是正整數時視為沒有', async () => {
    const error = await toApiError(
      problem(
        503,
        {
          type: 'about:blank',
          title: 'Service Unavailable',
          status: 503,
          code: 'SYSTEM_SHUTTING_DOWN',
          detail: '更新中',
        },
        { 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' },
      ),
    );

    expect(error.retryAfterSeconds).toBeNull();
  });

  it('回應不是 problem+json 時 code 為 null、detail 為空字串', async () => {
    const error = await toApiError(
      new Response('<html>Bad Gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    expect(error.status).toBe(502);
    expect(error.code).toBeNull();
    expect(error.detail).toBe('');
    expect(error.errors).toEqual([]);
  });

  it('不是 problem+json 的 JSON 即使帶 code 也不當成後端錯誤碼', async () => {
    const error = await toApiError(
      new Response(JSON.stringify({ code: 'ACCESS_FORBIDDEN', detail: '來自閘道' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(error.code).toBeNull();
    expect(error.detail).toBe('');
  });

  it('JSON 內容缺少 code 時 code 為 null', async () => {
    const error = await toApiError(problem(500, { message: 'oops' }));

    expect(error.code).toBeNull();
    expect(error.detail).toBe('');
  });
});

describe('isRetryable', () => {
  it('網路錯誤可以重試', () => {
    expect(isRetryable(new NetworkError(new TypeError('Failed to fetch')))).toBe(true);
  });

  it('5xx 可以重試', () => {
    expect(isRetryable(new ApiError({ status: 503 }))).toBe(true);
  });

  it('4xx 不重試', () => {
    for (const status of [401, 403, 404, 409, 429]) {
      expect(isRetryable(new ApiError({ status }))).toBe(false);
    }
  });

  it('其他錯誤不重試', () => {
    expect(isRetryable(new Error('bug'))).toBe(false);
  });
});
