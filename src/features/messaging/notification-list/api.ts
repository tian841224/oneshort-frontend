import { api } from '../../../shared/api';

export async function getNotifications(cursor: string | undefined, signal: AbortSignal) {
  const { data } = await api.GET('/me/notifications', {
    signal,
    params: { query: cursor === undefined ? {} : { cursor } },
  });
  if (!data) throw new Error('通知列表缺少回應內容');
  return data;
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
