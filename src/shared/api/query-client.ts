import { type InvalidateQueryFilters, QueryClient } from '@tanstack/react-query';
import { isRetryable } from './errors';
import { retryDeadline } from './retry';

const MAX_QUERY_RETRIES = 3;

/**
 * 讀取只在沒有指定等待時間的 5xx 與網路錯誤時重試。寫入一律由使用者手動重送。
 * 離線時暫停、恢復連線後重抓，沿用 TanStack Query 的預設行為。
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          failureCount < MAX_QUERY_RETRIES && isRetryable(error) && !retryDeadline(error, 0),
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/** 重讀並捨棄進行中的讀取。第一次讀取還沒完成時，只呼叫 invalidateQueries 會沿用那次的結果，漏掉期間的變動。 */
export async function restartQueries(client: QueryClient, filters: InvalidateQueryFilters) {
  await client.cancelQueries(filters);
  await client.invalidateQueries(filters);
}
