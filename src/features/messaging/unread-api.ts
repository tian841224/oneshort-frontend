import { api } from '../../shared/api';

export async function getUnreadCount(signal: AbortSignal) {
  const { data } = await api.GET('/me/notifications/unread-count', { signal });
  if (!data) throw new Error('未讀通知數缺少回應內容');
  return data.unread_count;
}
