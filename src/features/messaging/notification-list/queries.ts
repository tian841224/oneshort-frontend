import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  canRead,
  rememberLimit,
  retryDeadline,
  useIntentKey,
  usePages,
  useRetryAt,
  useRetrySeconds,
} from '../../../shared/api';
import { useAccountWrite } from '../../identity';
import { notificationKeys, useReadOwn } from '../notifications';
import {
  deleteReadNotifications,
  getNotifications,
  readAllNotifications,
  readNotification,
} from './api';

const listKeys = {
  list: (account: string) => [...notificationKeys.all(), 'list', account] as const,
  listLimit: (account: string) => ['messaging', 'notification-list-limit', account] as const,
  writeRetryAt: () => ['messaging', 'notification-write-retry-at'] as const,
};

/** 本人的通知，新的在前。收起後立即丟棄清單，只留下限流的錯誤，重新展開才不會在期限內重讀。 */
export function useNotifications(account: string) {
  const client = useQueryClient();
  const readOwn = useReadOwn();
  const limitKey = listKeys.listLimit(account);
  const { data: limit } = useQuery<{ error: Error; errorUpdatedAt: number }>({
    queryKey: limitKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const list = usePages(
    listKeys.list(account),
    async (cursor, signal) => {
      try {
        return await readOwn(account, () => getNotifications(cursor, signal));
      } catch (error) {
        if (retryDeadline(error, 0))
          client.setQueryData(limitKey, { error, errorUpdatedAt: Date.now() });
        throw error;
      }
    },
    {
      gcTime: 0,
      enabled: (query) =>
        canRead(query) && Date.now() >= retryDeadline(limit?.error, limit?.errorUpdatedAt ?? 0),
    },
  );
  // 重新展開後還沒讀過，沿用收起前的限流錯誤。
  return list.isPending && list.fetchStatus === 'idle' && limit
    ? { ...list, ...limit, isError: true }
    : list;
}

/** 重讀清單與未讀數。 */
export function useRereadNotifications() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: notificationKeys.all() });
}

/** 標為已讀與清除。結束後重讀清單與未讀數，一律以後端為準，不自行加減。 */
export function useNotificationWrites(account: string) {
  const client = useQueryClient();
  const verify = useAccountWrite();
  const reread = useRereadNotifications();
  const keyed = useIntentKey();
  const seconds = useRetrySeconds(useRetryAt(listKeys.writeRetryAt()));
  async function write(send: () => Promise<unknown>) {
    // 操作排隊時前一筆可能還沒回覆。輪到這筆時再檢查期限，不自動延後送出。
    const deadline = client.getQueryData<number>(listKeys.writeRetryAt()) ?? 0;
    if (Date.now() < deadline) {
      throw new ApiError({ status: 0, detail: '請等倒數結束後再試。' });
    }
    await verify(account, send);
  }

  const settle = {
    // 同分頁的操作依序取得跨分頁鎖。每筆輪到時，仍要以原帳號核對 Cookie。
    scope: { id: 'notification-write:' + account },
    onSuccess: reread,
    onError: (error: Error) => {
      rememberLimit(client, listKeys.writeRetryAt(), error);
      void reread();
    },
  };
  const read = useMutation({
    mutationFn: (id: string) =>
      write(() => keyed('read:' + id, (key) => readNotification(id, key))),
    ...settle,
  });
  const readAll = useMutation({
    mutationFn: () => write(() => keyed('read-all', readAllNotifications)),
    ...settle,
  });
  const clear = useMutation({
    // 後端只清除已讀的通知。先全部標為已讀，兩步之間才收到的通知仍是未讀，不會被清除。
    mutationFn: async () => {
      await write(() => keyed('clear:read-all', readAllNotifications));
      // 兩步之間也可能換人，清除後無法復原。
      await write(() => keyed('clear', deleteReadNotifications));
    },
    ...settle,
  });
  return { read, readAll, clear, seconds };
}
