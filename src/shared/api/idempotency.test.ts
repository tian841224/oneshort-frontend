import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from './errors';
import { keepsIdempotencyKey, useIdempotencyKey, useIntentKey } from './idempotency';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('keepsIdempotencyKey', () => {
  it('沒收到回應、5xx、429 時沿用，後端沒有記錄這次結果', () => {
    expect(keepsIdempotencyKey(new NetworkError(new TypeError('Failed to fetch')))).toBe(true);
    expect(keepsIdempotencyKey(new ApiError({ status: 503 }))).toBe(true);
    expect(keepsIdempotencyKey(new ApiError({ status: 500, code: 'SYSTEM_INTERNAL_ERROR' }))).toBe(
      true,
    );
    expect(keepsIdempotencyKey(new ApiError({ status: 429, code: 'REQUEST_RATE_LIMITED' }))).toBe(
      true,
    );
  });

  it('401 ACCESS_SESSION_REQUIRED 時沿用，重新登入後重送同一個操作', () => {
    expect(
      keepsIdempotencyKey(new ApiError({ status: 401, code: 'ACCESS_SESSION_REQUIRED' })),
    ).toBe(true);
  });

  it('409 REQUEST_IN_PROGRESS 時沿用，第一次的請求還在處理', () => {
    expect(keepsIdempotencyKey(new ApiError({ status: 409, code: 'REQUEST_IN_PROGRESS' }))).toBe(
      true,
    );
  });

  it('其他 4xx 換新，後端已記錄這次結果，沿用只會重放同一個錯誤', () => {
    expect(
      keepsIdempotencyKey(new ApiError({ status: 409, code: 'PARTY_ACTIVITY_CONFLICT' })),
    ).toBe(false);
    expect(
      keepsIdempotencyKey(new ApiError({ status: 422, code: 'REQUEST_VALIDATION_FAILED' })),
    ).toBe(false);
    expect(
      keepsIdempotencyKey(new ApiError({ status: 409, code: 'IDEMPOTENCY_KEY_MISMATCH' })),
    ).toBe(false);
    expect(
      keepsIdempotencyKey(new ApiError({ status: 401, code: 'IDENTITY_INVALID_CREDENTIALS' })),
    ).toBe(false);
  });

  it('429 與 503 是後端重放的結果時換新，沿用只會一直拿到同一個錯誤', () => {
    expect(keepsIdempotencyKey(new ApiError({ status: 503, replayed: true }))).toBe(false);
    expect(
      keepsIdempotencyKey(
        new ApiError({ status: 429, code: 'REQUEST_RATE_LIMITED', replayed: true }),
      ),
    ).toBe(false);
  });

  it('請求被取消時沿用，寫入可能已經送到後端', () => {
    expect(keepsIdempotencyKey(new DOMException('aborted', 'AbortError'))).toBe(true);
  });

  it('不是 API 錯誤時換新', () => {
    expect(keepsIdempotencyKey(new Error('bug'))).toBe(false);
  });
});

describe('useIdempotencyKey', () => {
  it('產生 UUID v4 格式的鍵', () => {
    const { result } = renderHook(() => useIdempotencyKey());

    expect(result.current.key).toMatch(UUID);
  });

  it('重新渲染時沿用同一把', () => {
    const { result, rerender } = renderHook(() => useIdempotencyKey());
    const first = result.current.key;

    rerender();

    expect(result.current.key).toBe(first);
  });

  it('成功後換新的鍵', () => {
    const { result } = renderHook(() => useIdempotencyKey());
    const first = result.current.key;

    act(() => {
      result.current.settle();
    });

    expect(result.current.key).toMatch(UUID);
    expect(result.current.key).not.toBe(first);
  });

  it('建房網路斷線後重送仍用同一把', () => {
    const { result } = renderHook(() => useIdempotencyKey());
    const first = result.current.key;

    act(() => {
      result.current.settle(new NetworkError(new TypeError('Failed to fetch')));
    });

    expect(result.current.key).toBe(first);
  });

  it('建房回 409 PARTY_ACTIVITY_CONFLICT 後下一次送出用新的鍵', () => {
    const { result } = renderHook(() => useIdempotencyKey());
    const first = result.current.key;

    act(() => {
      result.current.settle(new ApiError({ status: 409, code: 'PARTY_ACTIVITY_CONFLICT' }));
    });

    expect(result.current.key).not.toBe(first);
  });
});

describe('useIntentKey', () => {
  function setup() {
    const { result } = renderHook(() => useIntentKey());
    const keys: string[] = [];
    async function send(intent: string, error?: Error) {
      await result
        .current(intent, (key) => {
          keys.push(key);
          return error ? Promise.reject(error) : Promise.resolve();
        })
        .catch(() => undefined);
    }
    return { keys, send };
  }
  const lost = new NetworkError(new TypeError('Failed to fetch'));

  /** 記下每次送出的鍵，由各個請求自己的 Promise 決定何時結束。 */
  function recorder() {
    const keys: string[] = [];
    const record = (response: Promise<unknown>) => (key: string) => {
      keys.push(key);
      return response;
    };
    return { keys, record };
  }

  it('沒收到回應後重送同一個操作，沿用同一把鍵', async () => {
    const { keys, send } = setup();
    await send('加入第 4 席', lost);
    await send('加入第 4 席');
    expect(keys[0]).toMatch(UUID);
    expect(keys[1]).toBe(keys[0]);
  });

  it('沒收到回應後改做其他操作，用新的鍵，回頭再做也不沿用舊的', async () => {
    const { keys, send } = setup();
    await send('加入第 4 席', lost);
    await send('加入第 5 席', lost);
    await send('加入第 4 席');
    expect(new Set(keys).size).toBe(3);
  });

  it('成功或後端已記錄錯誤後，下一次用新的鍵', async () => {
    const { keys, send } = setup();
    await send('加入第 4 席');
    await send('加入第 4 席', new ApiError({ status: 409, code: 'PARTY_ACTIVITY_CONFLICT' }));
    await send('加入第 4 席');
    expect(new Set(keys).size).toBe(3);
  });

  it('前一個請求較晚結束時，不影響後一個操作的鍵', async () => {
    const { result } = renderHook(() => useIntentKey());
    const { keys, record } = recorder();
    let finish!: () => void;
    const first = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const earlier = result.current('加入第 4 席', record(first));
    await expect(result.current('加入第 5 席', record(Promise.reject(lost)))).rejects.toBe(lost);
    finish();
    await earlier;
    await result.current('加入第 5 席', record(Promise.resolve()));
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe(keys[1]);
  });

  it('同一個操作還在處理時重送，第一次成功後仍沿用同一把鍵取得結果', async () => {
    const { result } = renderHook(() => useIntentKey());
    const { keys, record } = recorder();
    const busy = new ApiError({ status: 409, code: 'REQUEST_IN_PROGRESS' });
    let finish!: () => void;
    const first = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const earlier = result.current('快速加入', record(first));
    await expect(result.current('快速加入', record(Promise.reject(busy)))).rejects.toBe(busy);
    finish();
    await earlier;
    await result.current('快速加入', record(Promise.resolve()));
    expect(new Set(keys).size).toBe(1);
  });

  it('回傳送出的結果，失敗時丟出原本的錯誤', async () => {
    const { result } = renderHook(() => useIntentKey());
    await expect(result.current('查詢', () => Promise.resolve('完成'))).resolves.toBe('完成');
    await expect(result.current('查詢', () => Promise.reject(lost))).rejects.toBe(lost);
  });
});
