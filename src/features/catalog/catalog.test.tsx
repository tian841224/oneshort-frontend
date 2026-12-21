import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { components } from '../../contract/openapi.gen';
import { server } from '../../mocks/server';
import { ApiError, createQueryClient } from '../../shared/api';
import { catalogName, useJobClasses, useMaps, useRaidTargets } from './index';

const base = 'http://localhost:8080/api/v3/catalog';

afterEach(() => {
  vi.useRealTimers();
});

function provider() {
  const client = createQueryClient();
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function serveCatalog() {
  const jobs: components['schemas']['ListCatalogJobClassItem'] = {
    items: [{ id: 0, name: '初心者' }],
    next_cursor: null,
  };
  const maps: components['schemas']['ListCatalogMapItem'] = {
    items: [{ id: 1001, code: '01001', name: '大菇菇', region: '楓之島' }],
    next_cursor: null,
  };
  const raids: components['schemas']['ListCatalogRaidTargetItem'] = {
    items: [
      {
        id: '01a23ecd-c647-7234-ba54-08e800177607',
        kind: 'GROUP',
        name: '月妙組隊任務',
        sort_order: 2,
      },
      { id: '01a23ecd-c633-7065-999b-7083917dde3e', kind: 'BOSS', name: '拉圖斯', sort_order: 1 },
    ],
    next_cursor: null,
  };
  server.use(
    http.get(base + '/job-classes', () => HttpResponse.json(jobs)),
    http.get(base + '/maps', () => HttpResponse.json(maps)),
    http.get(base + '/raid-targets', () => HttpResponse.json(raids)),
  );
  return { jobs, maps, raids };
}

function useAllCatalogs() {
  return { jobs: useJobClasses(), maps: useMaps(), raids: useRaidTargets() };
}

it('三類主檔分開讀取，保留地區、代碼及兩種招募目標的原始順序', async () => {
  const { jobs, maps, raids } = serveCatalog();
  const { result } = renderHook(useAllCatalogs, { wrapper: provider() });
  expect(result.current.jobs.isPending).toBe(true);
  await waitFor(() => {
    expect(result.current.jobs.data).toEqual(jobs.items);
    expect(result.current.maps.data).toEqual(maps.items);
    expect(result.current.raids.data).toEqual(raids.items);
  });
  expect(catalogName(result.current.jobs.data, 0)).toBe('初心者');
  expect(catalogName(result.current.maps.data, 1001)).toBe('大菇菇');
  expect(catalogName(result.current.raids.data, '01a23ecd-c633-7065-999b-7083917dde3e')).toBe(
    '拉圖斯',
  );
});

it('主檔尚未載入或查無 ID 時保留原值', () => {
  expect(catalogName(undefined, 0)).toBe('0');
  expect(catalogName([], 'unknown')).toBe('unknown');
});

it('重新掛載時沿用五分鐘內的資料，到期才取得更新', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const start = Date.UTC(2026, 0, 1);
  vi.setSystemTime(start);
  const { jobs, maps, raids } = serveCatalog();
  const wrapper = provider();
  const first = renderHook(useAllCatalogs, { wrapper });
  await waitFor(() => {
    for (const query of Object.values(first.result.current)) {
      expect(query.isSuccess).toBe(true);
    }
  });
  first.unmount();
  jobs.items = [];
  maps.items = [];
  raids.items = [];
  vi.setSystemTime(start + 299_999);
  const cached = renderHook(useAllCatalogs, { wrapper });
  for (const query of Object.values(cached.result.current)) {
    expect(query.isFetching).toBe(false);
    expect(query.data).not.toEqual([]);
  }
  expect(cached.result.current.jobs.data).toEqual([{ id: 0, name: '初心者' }]);
  expect(cached.result.current.maps.data?.[0]?.code).toBe('01001');
  expect(cached.result.current.raids.data).toHaveLength(2);
  cached.unmount();
  vi.setSystemTime(start + 300_000);
  const refreshed = renderHook(useAllCatalogs, { wrapper });
  await waitFor(() => {
    for (const query of Object.values(refreshed.result.current)) {
      expect(query.data).toEqual([]);
    }
  });
});

it.each([
  { seconds: 10, remount: 9 },
  { seconds: 600, remount: 301 },
])(
  '地圖被限流 $seconds 秒時保留錯誤碼與重試時間，其他主檔仍可讀取',
  async ({ seconds, remount }) => {
    vi.useFakeTimers();
    const problem: components['schemas']['Problem'] = {
      type: 'about:blank',
      status: 429,
      title: '請稍後再試',
      detail: '',
      code: 'REQUEST_RATE_LIMITED',
    };
    const jobs: components['schemas']['ListCatalogJobClassItem'] = { items: [], next_cursor: null };
    server.use(
      http.get(base + '/maps', () =>
        HttpResponse.json(problem, {
          status: 429,
          headers: { 'Content-Type': 'application/problem+json', 'Retry-After': String(seconds) },
        }),
      ),
      http.get(base + '/job-classes', () => HttpResponse.json(jobs)),
    );
    const wrapper = provider();
    const { result, unmount } = renderHook(() => ({ maps: useMaps(), jobs: useJobClasses() }), {
      wrapper,
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(result.current.maps.error).toBeInstanceOf(ApiError);
    expect(result.current.jobs.data).toEqual([]);
    expect(result.current.maps.error).toMatchObject({
      status: 429,
      code: 'REQUEST_RATE_LIMITED',
      retryAfterSeconds: seconds,
    });
    unmount();
    serveCatalog();
    await vi.advanceTimersByTimeAsync(remount * 1000 - 50);
    const blocked = renderHook(useMaps, { wrapper });
    expect(blocked.result.current.isFetching).toBe(false);
    expect(blocked.result.current.error).toMatchObject({ status: 429 });
    blocked.unmount();
    await vi.advanceTimersByTimeAsync((seconds - remount) * 1000);
    const resumed = renderHook(useMaps, { wrapper });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(resumed.result.current.data?.[0]?.name).toBe('大菇菇');
  },
);

it('主檔暫時無法提供時自動重試並取得資料', async () => {
  vi.useFakeTimers();
  serveCatalog();
  server.use(
    http.get(base + '/maps', () => new HttpResponse(null, { status: 503 }), { once: true }),
  );
  const { result } = renderHook(useMaps, { wrapper: provider() });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(999);
  });
  expect(result.current.failureReason).toMatchObject({ status: 503 });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(result.current.data?.[0]?.name).toBe('大菇菇');
});

it('離線時暫停查詢，恢復連線後取得資料', async () => {
  serveCatalog();
  onlineManager.setOnline(false);
  try {
    const { result } = renderHook(useRaidTargets, { wrapper: provider() });
    expect(result.current.fetchStatus).toBe('paused');
    act(() => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => {
      expect(result.current.data?.[0]?.name).toBe('月妙組隊任務');
    });
  } finally {
    onlineManager.setOnline(true);
  }
});
