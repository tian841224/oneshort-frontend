import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, canRead } from '../../shared/api';
import { partyKeys } from './access';
import { readWithLimit } from './read-limit';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it.each([429, 503])(
  '收到 %i 只保留原帳號該項讀取期限，期間不重讀，其他人與資源可讀',
  async (status) => {
    const client = new QueryClient();
    const { signal } = new AbortController();
    const detail = [...partyKeys.detail('a'), 'account'];
    const read = vi.fn(() => Promise.resolve('完成'));
    read.mockRejectedValueOnce(
      new ApiError({
        status,
        retryAfterSeconds: 600,
        detail: '不保存說明',
        requestId: '不保存識別碼',
      }),
    );
    const load = (resource: string[]) => readWithLimit(client, resource, signal, read);
    await expect(load(detail)).rejects.toMatchObject({ status });
    await vi.advanceTimersByTimeAsync(360_000);
    await expect(load(detail)).rejects.toMatchObject({
      status,
      retryAfterSeconds: 240,
      detail: '',
      requestId: null,
    });
    expect(read).toHaveBeenCalledOnce();
    await expect(load([...partyKeys.detail('a'), 'other'])).resolves.toBe('完成');
    await expect(load([...partyKeys.detail('b'), 'account'])).resolves.toBe('完成');
    await expect(load([...partyKeys.queue('a'), 'account'])).resolves.toBe('完成');
    await vi.advanceTimersByTimeAsync(240_000);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    await expect(load(detail)).resolves.toBe('完成');
  },
);

it('未指定等候時間時可立即重讀，較短的晚到期限不會提早解除倒數', async () => {
  const client = new QueryClient();
  const { signal } = new AbortController();
  const key = [...partyKeys.myApplications(), 'a'];
  const read = (seconds?: number) =>
    readWithLimit(client, key, signal, () =>
      Promise.reject(new ApiError({ status: 503, retryAfterSeconds: seconds ?? null })),
    );
  await expect(read()).rejects.toMatchObject({ retryAfterSeconds: null });
  await Promise.allSettled([read(60), read(5)]);
  await vi.advanceTimersByTimeAsync(10_000);
  await expect(read()).rejects.toMatchObject({ retryAfterSeconds: 50 });
  client.clear();
});

it.each([
  ['同時', 0],
  ['晚 10 毫秒', 10],
])('查詢與期限%s記下錯誤，期滿後都只替使用中的資料補讀一次', async (_, delay) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryKey = [...partyKeys.myRooms(), 'account'];
  const unused = [...partyKeys.myApplications(), 'account'];
  const reads = { rooms: vi.fn(), unused: vi.fn() };
  const limited = () => Promise.reject(new ApiError({ status: 429, retryAfterSeconds: 30 }));
  reads.rooms.mockImplementationOnce(limited).mockImplementationOnce(limited);
  reads.rooms.mockImplementation(() => Promise.resolve(['在隊']));
  reads.unused.mockImplementation(limited);
  const observer = new QueryObserver(client, {
    queryKey,
    enabled: canRead,
    queryFn: async ({ signal }) => {
      try {
        return await readWithLimit(
          client,
          queryKey,
          signal,
          () => reads.rooms() as Promise<string[]>,
        );
      } catch (error) {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        throw error;
      }
    },
  });
  const stop = observer.subscribe(() => undefined);
  await expect(
    client.query({
      queryKey: unused,
      queryFn: ({ signal }) =>
        readWithLimit(client, unused, signal, () => reads.unused() as Promise<string[]>),
    }),
  ).rejects.toMatchObject({ status: 429 });
  await vi.advanceTimersByTimeAsync(29_000);
  expect(reads.rooms).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(2000);
  expect(reads.rooms).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(reads.rooms).toHaveBeenCalledTimes(2);
  expect(reads.unused).toHaveBeenCalledOnce();
  await observer.refetch();
  expect(client.getQueryData(queryKey)).toEqual(['在隊']);
  stop();
  client.clear();
});
