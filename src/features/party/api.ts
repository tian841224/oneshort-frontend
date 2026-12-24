import { api } from '../../shared/api';
import type { LobbyFilters } from './rules';

// 房間有變動時會重讀已載入的每一頁。一頁取契約允許的上限，減少請求次數，避免用完每分鐘的讀取額度。
const PAGE_SIZE = 100;

export async function getParties(
  filters: LobbyFilters,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/parties', {
    signal,
    params: { query: { ...filters, limit: PAGE_SIZE, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('房間列表缺少回應內容');
  return data;
}
