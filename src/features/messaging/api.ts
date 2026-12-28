import { api } from '../../shared/api';

/** 最近 24 小時、最多 100 則，由舊到新，不分頁。 */
export async function getLobbyMessages(signal: AbortSignal) {
  const { data } = await api.GET('/lobby/messages', { signal });
  if (!data) throw new Error('大廳聊天紀錄缺少回應內容');
  return data.items;
}

/** 本人這次入隊後的訊息，範圍同大廳。沒有資格時回 404。 */
export async function getPartyMessages(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/parties/{partyId}/messages', {
    signal,
    params: { path: { partyId } },
  });
  if (!data) throw new Error('隊伍聊天紀錄缺少回應內容');
  return data.items;
}

export async function getNotifications(cursor: string | undefined, signal: AbortSignal) {
  const { data } = await api.GET('/me/notifications', {
    signal,
    params: { query: cursor === undefined ? {} : { cursor } },
  });
  if (!data) throw new Error('通知列表缺少回應內容');
  return data;
}

export async function getUnreadCount(signal: AbortSignal) {
  const { data } = await api.GET('/me/notifications/unread-count', { signal });
  if (!data) throw new Error('未讀通知數缺少回應內容');
  return data.unread_count;
}

export async function readNotification(notificationId: string, key: string) {
  await api.PATCH('/me/notifications/{notificationId}', {
    params: { path: { notificationId }, header: { 'Idempotency-Key': key } },
    body: { read: true },
  });
}

export async function readAllNotifications(key: string) {
  await api.PATCH('/me/notifications', {
    params: { header: { 'Idempotency-Key': key } },
    body: { read: true },
  });
}

export async function deleteReadNotifications(key: string) {
  await api.DELETE('/me/notifications', {
    params: { query: { status: 'read' }, header: { 'Idempotency-Key': key } },
  });
}
