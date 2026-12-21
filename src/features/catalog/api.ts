import { api } from '../../shared/api';

export async function getJobClasses(signal: AbortSignal) {
  const { data } = await api.GET('/catalog/job-classes', { signal });
  if (!data) throw new Error('職業主檔缺少回應內容');
  return data.items;
}

export async function getMaps(signal: AbortSignal) {
  const { data } = await api.GET('/catalog/maps', { signal });
  if (!data) throw new Error('地圖主檔缺少回應內容');
  return data.items;
}

export async function getRaidTargets(signal: AbortSignal) {
  const { data } = await api.GET('/catalog/raid-targets', { signal });
  if (!data) throw new Error('副本與 BOSS 主檔缺少回應內容');
  return data.items;
}
