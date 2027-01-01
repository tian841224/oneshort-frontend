import { notifyManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { outdateReads, readCurrent, readCurrentItems } from './current-read';

const key = ['rooms', 'account'];

/** 訂閱查詢並記下畫面會顯示的內容。畫面等通知排程後才更新，並讀取當下的結果。 */
function show(client: QueryClient, queryFn: () => Promise<unknown>) {
  const observer = new QueryObserver(client, { queryKey: key, queryFn });
  const shown = vi.fn<(data: unknown) => void>();
  const stop = observer.subscribe(
    notifyManager.batchCalls(() => {
      const { data } = observer.getCurrentResult();
      if (data !== undefined) shown(data);
    }),
  );
  return { shown, stop };
}

/** 依序回覆 replies，之後沿用最後一筆。第一次回覆前執行 during。 */
function serve<T>(replies: [T, ...T[]], during: () => void = () => undefined) {
  const read = vi.fn(async () => {
    const count = read.mock.calls.length;
    await Promise.resolve();
    if (count === 1) during();
    return replies[Math.min(count, replies.length) - 1] ?? replies[0];
  });
  return read;
}

function lose(client: QueryClient, name: string, resource = ['rooms'], account = 'account') {
  outdateReads(client, resource, account, (item: string) => item === name);
}

async function settled(client: QueryClient, read: () => unknown, times: number) {
  await vi.waitFor(() => {
    expect(read).toHaveBeenCalledTimes(times);
    expect(client.isFetching()).toBe(0);
  });
}

it.each([
  ['單筆內容', '甲', '丙'],
  ['整份清單', ['甲', '乙'], ['乙']],
])('%s在讀取期間失去資格時不採用，重讀後相同結果不再觸發', async (_, before, after) => {
  const client = new QueryClient();
  const read = serve<unknown>([before, after], () => {
    lose(client, '甲');
  });
  const { shown, stop } = show(client, () => readCurrent(client, key, read));
  await settled(client, read, 2);
  await client.refetchQueries({ queryKey: key });
  await settled(client, read, 3);
  stop();
  expect(client.getQueryData(key)).toEqual(after);
  expect(JSON.stringify(shown.mock.calls)).not.toContain('甲');
});

it('逐項比對的清單先顯示其餘內容，再重讀一次', async () => {
  const client = new QueryClient();
  const read = serve([['甲', '乙'], ['乙']], () => {
    lose(client, '甲');
  });
  const { shown, stop } = show(client, () => readCurrentItems(client, key, read));
  await settled(client, read, 2);
  stop();
  expect(shown).toHaveBeenCalledWith(['乙']);
  expect(JSON.stringify(shown.mock.calls)).not.toContain('甲');
});

it('逐項比對的清單重讀失敗時仍保留其餘項目', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const read = serve([['甲', '乙']], () => {
    lose(client, '甲');
  });
  const { stop } = show(client, () =>
    readCurrentItems(client, key, () =>
      read.mock.calls.length ? Promise.reject(new Error('連線失敗')) : read(),
    ),
  );
  await vi.waitFor(() => {
    expect(client.getQueryState(key)?.status).toBe('error');
  });
  stop();
  expect(client.getQueryData(key)).toEqual(['乙']);
});

it.each([
  ['回覆不含失去的項目', ['rooms'], 'account', '丙'],
  ['失去的項目屬於其他帳號', ['rooms'], 'other', '甲'],
  ['失去的項目屬於其他資源', ['details'], 'account', '甲'],
])('%s時只讀一次', async (_, resource, account, name) => {
  const client = new QueryClient();
  const read = serve([['甲', '乙']], () => {
    lose(client, name, resource, account);
  });
  const { stop } = show(client, () => readCurrentItems(client, key, read));
  await settled(client, read, 1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  stop();
  expect(client.getQueryData(key)).toEqual(['甲', '乙']);
  expect(read).toHaveBeenCalledOnce();
});

it.each([
  ['單筆內容', '甲', '乙'],
  ['清單', ['甲', '乙'], ['乙']],
])('%s通過比對、畫面還沒更新前失去資格，也不顯示舊內容', async (kind, before, after) => {
  const client = new QueryClient();
  const read = serve<unknown>([before, after]);
  const received = vi.fn();
  client.getQueryCache().subscribe(({ query }) => {
    if (received.mock.calls.length || query.state.data !== before) return;
    received();
    lose(client, '甲');
  });
  const { shown, stop } = show(client, () =>
    kind === '清單'
      ? readCurrentItems(client, key, read as () => Promise<unknown[]>)
      : readCurrent(client, key, read),
  );
  await settled(client, read, 2);
  stop();
  expect(received).toHaveBeenCalledOnce();
  expect(client.getQueryData(key)).toEqual(after);
  expect(JSON.stringify(shown.mock.calls)).not.toContain('甲');
});

it('讀取失敗時保留原本的錯誤，之後的失權不影響下一次讀取', async () => {
  const client = new QueryClient();
  const read = serve(['甲']);
  read.mockRejectedValueOnce(new Error('連線失敗'));
  const load = () => client.query({ queryKey: key, queryFn: () => readCurrent(client, key, read) });
  await expect(load()).rejects.toThrow('連線失敗');
  lose(client, '甲');
  await expect(load()).resolves.toBe('甲');
  expect(read).toHaveBeenCalledTimes(2);
});
