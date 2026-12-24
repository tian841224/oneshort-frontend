import { useCallback, useRef, useState } from 'react';
import { ApiError, NetworkError } from './errors';

/**
 * 寫入失敗後，下一次送出是否沿用同一把 Idempotency-Key。
 * 後端處理完的請求不論成功或錯誤，24 小時內用同一把鍵重送都只會重放第一次的結果，
 * 所以只有後端沒記錄結果的情況才沿用：沒收到回應（含請求被取消，寫入可能已送達）、不是重放的 5xx 與 429、
 * 需要重新登入、第一次的請求還在處理。其他 4xx 與重放的錯誤沿用只會拿到同一個錯誤，要換新。
 */
export function keepsIdempotencyKey(error: unknown): boolean {
  if (error instanceof NetworkError) {
    return true;
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  if (!(error instanceof ApiError) || error.replayed) {
    return false;
  }
  if (error.status >= 500 || error.status === 429) {
    return true;
  }
  return error.code === 'ACCESS_SESSION_REQUIRED' || error.code === 'REQUEST_IN_PROGRESS';
}

/**
 * 一次使用者意圖一把 Idempotency-Key。請求結束後呼叫 `settle()`：成功不帶參數，失敗帶錯誤，
 * 由 `keepsIdempotencyKey` 決定下一次送出要沿用還是換新。
 */
export function useIdempotencyKey() {
  const [key, setKey] = useState(() => crypto.randomUUID());
  const settle = useCallback((error?: unknown) => {
    if (error === undefined || !keepsIdempotencyKey(error)) {
      setKey(crypto.randomUUID());
    }
  }, []);
  return { key, settle };
}

/**
 * 同一個元件可以送出多種操作時，以 intent 分辨是不是同一次意圖，內容不同就用不同的字串。
 * 只有緊接著重送同一個操作才沿用鍵，期間做過其他操作後，沿用只會得到第一次的結果。
 */
export function useIntentKey() {
  const last = useRef<{ intent: string; key: string } | null>(null);
  return async <Result>(intent: string, send: (key: string) => Promise<Result>) => {
    const key = last.current?.intent === intent ? last.current.key : crypto.randomUUID();
    const sent = { intent, key };
    last.current = sent;
    function forget() {
      // 等待期間可能已經送出其他操作，只清除自己的紀錄。
      if (last.current === sent) last.current = null;
    }
    try {
      const result = await send(key);
      forget();
      return result;
    } catch (error) {
      if (!keepsIdempotencyKey(error)) forget();
      throw error;
    }
  };
}
