import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  canRead,
  rememberLimit,
  retryDeadline,
  useIntentKey,
  usePages,
  useRetryAt,
  useRetrySeconds,
} from '../../shared/api';
import { useRealtimeEvent, useThrottledReread } from '../../shared/realtime';
import { useConfirmAccount } from '../identity';
import {
  deleteReadNotifications,
  getNotifications,
  getUnreadCount,
  readAllNotifications,
  readNotification,
} from './api';

/** 和聊天的查詢分開，首頁只需要未讀數，不必下載聊天的程式。 */
export const notificationKeys = {
  all: () => ['messaging', 'notifications'] as const,
  list: (account: string) => [...notificationKeys.all(), 'list', account] as const,
  unreadCount: (account: string | null) =>
    [...notificationKeys.all(), 'unread-count', account] as const,
  listLimit: (account: string) => ['messaging', 'notification-list-limit', account] as const,
  writeRetryAt: () => ['messaging', 'notification-write-retry-at'] as const,
};

/** 讀取前後都確認帳號。回應屬於 Cookie 目前的帳號，等待期間可能已經換人。 */
function useReadOwn() {
  const confirmAccount = useConfirmAccount();
  return async <T>(account: string, read: () => Promise<T>) => {
    await confirmAccount(account);
    const result = await read();
    await confirmAccount(account);
    return result;
  };
}

/** 後端計算的未讀數。未登入或身分未知時 account 為 undefined，不讀取。 */
export function useUnreadCount(account: string | undefined) {
  const readOwn = useReadOwn();
  const { data = 0 } = useQuery({
    queryKey: notificationKeys.unreadCount(account ?? null),
    queryFn: account ? ({ signal }) => readOwn(account, () => getUnreadCount(signal)) : skipToken,
    enabled: canRead,
    // 換帳號後立即丟棄，不留給之後的人。
    gcTime: 0,
  });
  return data;
}

/** 本人的通知，新的在前。收起後立即丟棄清單，只留下限流的錯誤，重新展開才不會在期限內重讀。 */
export function useNotifications(account: string) {
  const client = useQueryClient();
  const readOwn = useReadOwn();
  const limitKey = notificationKeys.listLimit(account);
  const { data: limit } = useQuery<{ error: Error; errorUpdatedAt: number }>({
    queryKey: limitKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const list = usePages(
    notificationKeys.list(account),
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

/** 收到通知時重讀清單與未讀數，短時間內收到多則時合併重讀。 */
export function useNotificationEvents() {
  useRealtimeEvent('notification.created', useThrottledReread(notificationKeys.all()));
}

/** 標為已讀與清除。結束後重讀清單與未讀數，一律以後端為準，不自行加減。 */
export function useNotificationWrites(account: string) {
  const client = useQueryClient();
  const confirmAccount = useConfirmAccount();
  const reread = useRereadNotifications();
  const keyed = useIntentKey();
  const seconds = useRetrySeconds(useRetryAt(notificationKeys.writeRetryAt()));
  const settle = {
    onSuccess: reread,
    onError: (error: Error) => {
      rememberLimit(client, notificationKeys.writeRetryAt(), error);
      void reread();
    },
  };
  const read = useMutation({
    mutationFn: (id: string) => keyed('read:' + id, (key) => readNotification(id, key)),
    ...settle,
  });
  const readAll = useMutation({
    mutationFn: async () => {
      await confirmAccount(account);
      await keyed('read-all', readAllNotifications);
    },
    ...settle,
  });
  const clear = useMutation({
    // 後端只清除已讀的通知。先全部標為已讀，兩步之間才收到的通知仍是未讀，不會被清除。
    mutationFn: async () => {
      await confirmAccount(account);
      await keyed('clear:read-all', readAllNotifications);
      // 兩步之間也可能換人，清除後無法復原。
      await confirmAccount(account);
      await keyed('clear', deleteReadNotifications);
    },
    ...settle,
  });
  return { read, readAll, clear, seconds };
}
