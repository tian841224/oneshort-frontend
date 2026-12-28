import { api } from '../../shared/api';
import type { OnlineFilters } from './rules';

// 有人上下線時會重讀已載入的每一頁。一頁取契約允許的上限，減少請求次數。
const PAGE_SIZE = 100;

export async function getOnlineCount(signal: AbortSignal) {
  const { data } = await api.GET('/stats/online', { signal });
  if (!data) throw new Error('在線人數缺少回應內容');
  return data.online_count;
}

export async function getOnlineCharacters(
  filters: OnlineFilters,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/stats/online-characters', {
    signal,
    params: { query: { ...filters, limit: PAGE_SIZE, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('線上成員缺少回應內容');
  return data;
}
