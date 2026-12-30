import { skipToken, useQuery } from '@tanstack/react-query';
import { canRead } from '../../shared/api';
import { useRealtimeEvent, useThrottledReread } from '../../shared/realtime';
import { useConfirmAccount } from '../identity';
import { getUnreadCount } from './unread-api';

/** 通知鈴和展開後的清單共用失效範圍，首頁只載入未讀數。 */
export const notificationKeys = {
  all: () => ['messaging', 'notifications'] as const,
  unreadCount: (account: string | null) =>
    [...notificationKeys.all(), 'unread-count', account] as const,
};

/** 讀取前後都確認帳號。回應屬於 Cookie 目前的帳號，等待期間可能已經換人。 */
export function useReadOwn() {
  const confirmAccount = useConfirmAccount();
  return async <T>(account: string, read: () => Promise<T>) => {
    await confirmAccount(account);
    const result = await read();
    // 不顯示零枚徽章。其餘私人內容在採用前都核對 Cookie，含漏收身分通知的訪客。
    await confirmAccount(account, result !== 0);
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

/** 收到通知時重讀清單與未讀數，短時間內收到多則時合併重讀。 */
export function useNotificationEvents() {
  useRealtimeEvent('notification.created', useThrottledReread(notificationKeys.all()));
}
