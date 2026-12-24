import { api } from '../../shared/api';

export async function getOnlineCount(signal: AbortSignal) {
  const { data } = await api.GET('/stats/online', { signal });
  if (!data) throw new Error('在線人數缺少回應內容');
  return data.online_count;
}
