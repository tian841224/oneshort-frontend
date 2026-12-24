import type { Query } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { ApiError } from './errors';

/** 429 帶 Retry-After 時可以再次讀取的時間，其他錯誤為 0。 */
export function retryDeadline(error: unknown, receivedAt: number) {
  return error instanceof ApiError && error.status === 429 && error.retryAfterSeconds
    ? receivedAt + error.retryAfterSeconds * 1000
    : 0;
}

/** 查詢的 enabled 條件：限流期限內不因重新掛載、視窗聚焦或即時事件而自動重讀。 */
export function canRead({ state }: Pick<Query, 'state'>) {
  return Date.now() >= retryDeadline(state.error, state.errorUpdatedAt);
}

/** 距離期限還有幾秒，每秒更新一次。 */
export function useRetrySeconds(deadline: number) {
  const subscribe = useCallback(
    (notify: () => void) => {
      let timer: number | undefined;
      function schedule() {
        const ms = deadline - Date.now();
        if (ms > 0) {
          timer = window.setTimeout(
            () => {
              notify();
              schedule();
            },
            ms % 1000 || 1000,
          );
        }
      }
      schedule();
      return () => {
        window.clearTimeout(timer);
      };
    },
    [deadline],
  );
  return useSyncExternalStore(subscribe, () =>
    Math.max(0, Math.ceil((deadline - Date.now()) / 1000)),
  );
}
