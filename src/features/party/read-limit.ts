import { hashKey, type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { ApiError, retryDeadline, useRetrySeconds } from '../../shared/api';

type Limit = Pick<ApiError, 'status' | 'code'> & { until: number };

const limitKey = (resource: QueryKey) => ['party-read-limit', ...resource];

/** 預覽只顯示等候秒數，不讀取房間，也不延長快取期限。 */
export function useReadSeconds(resource: QueryKey | undefined) {
  const client = useQueryClient();
  const subscribe = useCallback(
    (notify: () => void) => client.getQueryCache().subscribe(notify),
    [client],
  );
  const until = useSyncExternalStore(subscribe, () =>
    resource ? (client.getQueryData<Limit>(limitKey(resource))?.until ?? 0) : 0,
  );
  return useRetrySeconds(until);
}

const rereading = new WeakMap<QueryClient, Set<string>>();

/**
 * 讀取等待 wait 毫秒後，畫面仍在使用且讀取失敗的資料自動補讀一次。
 * 補讀又被擋時不再自動重試，由使用者依新的倒數決定。
 */
function rereadAfterLimit(client: QueryClient, queryKey: QueryKey, wait: number) {
  const active = rereading.get(client) ?? new Set<string>();
  rereading.set(client, active);
  const hash = hashKey(queryKey);
  if (active.has(hash)) return;
  setTimeout(() => {
    const query = client.getQueryCache().find({ queryKey, exact: true });
    if (!query) return;
    // 查詢比期限晚一點才記下錯誤，等待期間也可能收到較晚的期限。未到期前查詢都不算使用中。
    const rest = retryDeadline(query.state.error, query.state.errorUpdatedAt) - Date.now();
    if (rest > 0) {
      rereadAfterLimit(client, queryKey, rest);
      return;
    }
    const { status, fetchStatus } = query.state;
    if (!query.isActive() || fetchStatus !== 'idle' || status !== 'error') return;
    active.add(hash);
    void client.refetchQueries({ queryKey, exact: true }).finally(() => {
      active.delete(hash);
    });
  }, wait);
}

/** 讀取期限獨立於內容。撤權清除或查詢回收後，仍依同一帳號、資源的剩餘秒數等待。 */
export async function readWithLimit<T>(
  client: QueryClient,
  resource: QueryKey,
  signal: AbortSignal,
  read: () => Promise<T>,
  confirm?: () => Promise<void>,
) {
  const queryKey = limitKey(resource);
  const limit = () => client.getQueryData<Limit>(queryKey);
  const saved = limit();
  const now = Date.now();
  if (saved && now < saved.until)
    throw new ApiError({ ...saved, retryAfterSeconds: (saved.until - now) / 1000 });
  let result: T;
  try {
    result = await read();
  } catch (error) {
    signal.throwIfAborted();
    const duration = retryDeadline(error, 0);
    const until = Date.now() + duration;
    if (error instanceof ApiError && duration && until > (limit()?.until ?? 0)) {
      // 期限延長時重新計時。只保留顯示錯誤與倒數需要的欄位。
      client.removeQueries({ queryKey, exact: true });
      client.getQueryCache().build(client, {
        queryKey,
        initialData: { status: error.status, code: error.code, until },
        gcTime: duration,
      });
      rereadAfterLimit(client, resource, duration);
    }
    await confirm?.();
    signal.throwIfAborted();
    // 查詢在身分核對完成後才記錄錯誤，這段時間也已算進等待期限。
    if (duration && error instanceof ApiError) {
      const remaining = Math.max(0, (limit()?.until ?? until) - Date.now());
      throw new ApiError({
        status: error.status,
        code: error.code,
        retryAfterSeconds: remaining / 1000,
      });
    }
    throw error;
  }
  signal.throwIfAborted();
  await confirm?.();
  signal.throwIfAborted();
  return result;
}
