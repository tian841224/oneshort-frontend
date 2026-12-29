import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from './errors';
import { createQueryClient } from './query-client';

function retryOf(client: ReturnType<typeof createQueryClient>) {
  const retry = client.getDefaultOptions().queries?.retry;
  if (typeof retry !== 'function') {
    throw new Error('查詢預設的 retry 應該是函式');
  }
  return retry;
}

describe('createQueryClient', () => {
  it('讀取遇到 5xx 最多重試 3 次', () => {
    const retry = retryOf(createQueryClient());
    const error = new ApiError({ status: 503 });

    expect([0, 1, 2, 3].map((count) => retry(count, error))).toEqual([true, true, true, false]);
  });

  it('讀取遇到網路錯誤會重試', () => {
    const retry = retryOf(createQueryClient());

    expect(retry(0, new NetworkError(new TypeError('Failed to fetch')))).toBe(true);
  });

  it('503 指定等待秒數時不啟動自動重試', () => {
    const retry = retryOf(createQueryClient());
    expect(retry(0, new ApiError({ status: 503, retryAfterSeconds: 30 }))).toBe(false);
  });

  it('讀取遇到 4xx 不重試', () => {
    const retry = retryOf(createQueryClient());

    expect(retry(0, new ApiError({ status: 404 }))).toBe(false);
    expect(retry(0, new ApiError({ status: 429 }))).toBe(false);
  });

  it('寫入不自動重試', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
  });
});
