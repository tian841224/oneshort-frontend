import { api } from '../../shared/api';

/** 最近 24 小時、最多 100 則，由舊到新，不分頁。 */
export async function getLobbyMessages(signal: AbortSignal) {
  const { data } = await api.GET('/lobby/messages', { signal });
  if (!data) throw new Error('大廳聊天紀錄缺少回應內容');
  return data.items;
}
