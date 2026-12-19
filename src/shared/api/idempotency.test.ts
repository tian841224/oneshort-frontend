import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from './errors';
import { keepsIdempotencyKey, useIdempotencyKey } from './idempotency';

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
