import { type Query, type QueryClient, skipToken, useQuery } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { ApiError } from './errors';

/** 限流或服務暫停時依 Retry-After 等待，其他錯誤為 0。 */
export function retryDeadline(error: unknown, receivedAt: number) {
  return error instanceof ApiError &&
    (error.status === 429 || error.status === 503) &&
    error.retryAfterSeconds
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

/** 寫入遇到限流或服務暫停時遵守 Retry-After，關閉表單不會解除等待。 */
export function rememberLimit(client: QueryClient, queryKey: readonly string[], error: unknown) {
  const deadline = retryDeadline(error, Date.now());
  if (deadline) client.setQueryData<number>(queryKey, (at = 0) => Math.max(at, deadline));
}

export function useRetryAt(queryKey: readonly string[]) {
  const { data = 0 } = useQuery<number>({ queryKey, queryFn: skipToken, gcTime: Infinity });
  return data;
}
