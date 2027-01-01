import type { QueryClient, QueryKey } from '@tanstack/react-query';

type Lost = (item: never) => boolean;
interface Reading {
  queryKey: QueryKey;
  lost: Lost[];
}
/** 去除已失去資格的內容，沒有受影響時回傳原本的結果。無法只去除一部分時為 undefined。 */
type Keep<T> = (result: T, lost: (item: unknown) => boolean) => T | undefined;

const readings = new WeakMap<QueryClient, Set<Reading>>();

async function read<T>(
  client: QueryClient,
  queryKey: QueryKey,
  load: () => Promise<T>,
  keep: Keep<T>,
): Promise<T> {
  const active = readings.get(client) ?? new Set<Reading>();
  readings.set(client, active);
  const reading: Reading = { queryKey, lost: [] };
  const lost = (item: unknown) => reading.lost.some((matches) => matches(item as never));
  active.add(reading);
  let result: T;
  try {
    result = await load();
  } catch (error) {
    active.delete(reading);
    throw error;
  }
  const kept = keep(result, lost);
  if (kept === undefined) {
    active.delete(reading);
    return read(client, queryKey, load, keep);
  }
  // 比對後到查詢收下結果之間仍可能確認失權。收下的當下再比對一次，畫面不會更新成舊內容。
  const cache = client.getQueryCache();
  const query = cache.find({ queryKey, exact: true });
  function finish() {
    active.delete(reading);
    stop();
  }
  const stop = cache.subscribe((event) => {
    if (event.type !== 'updated' || event.query !== query || event.action.type !== 'success')
      return;
    finish();
    const saved = event.query.state.data as T;
    const current = keep(saved, lost);
    if (current === undefined) {
      void client.resetQueries({ queryKey, exact: true });
      return;
    }
    if (current !== saved) client.setQueryData(queryKey, current);
    if (current !== saved || kept !== result)
      void client.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false });
  });
  // 讀取已取消時不會再收下結果。
  setTimeout(finish);
  return kept;
}

/**
 * 讀取帳號專屬的內容。送出後才確認失去的資格若包含這份回覆，整份都不採用，改為重讀。
 * 送出時還不知道內容屬於誰，因此等回覆後才比對。
 */
export function readCurrent<T>(client: QueryClient, queryKey: QueryKey, load: () => Promise<T>) {
  return read(client, queryKey, load, (result, lost) =>
    [result].flat().some(lost) ? undefined : result,
  );
}

/** 清單可以逐項比對。先去除失去資格的項目，其餘照常使用，再重讀一次確認。 */
export function readCurrentItems<Item>(
  client: QueryClient,
  queryKey: QueryKey,
  load: () => Promise<Item[]>,
) {
  return read(client, queryKey, load, (items, lost) =>
    items.some(lost) ? items.filter((item) => !lost(item)) : items,
  );
}

/** 記下帳號失去的資格。resource 是資源的查詢鍵前綴，帳號固定在查詢鍵的最後一項。 */
export function outdateReads(
  client: QueryClient,
  resource: QueryKey,
  account: string | null,
  lost: Lost,
) {
  for (const { queryKey, lost: noted } of readings.get(client) ?? [])
    if (queryKey.at(-1) === account && resource.every((part, index) => queryKey[index] === part))
      noted.push(lost);
}
