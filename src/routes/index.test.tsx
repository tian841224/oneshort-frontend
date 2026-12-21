import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../mocks/server';
import { base, problem } from '../features/identity/fixtures';
import { routeTree } from '../routeTree.gen';

beforeEach(() => {
  // jsdom 沒有視窗捲動，實際捲動位置由瀏覽器測試驗證。
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
});

afterEach(() => {
  vi.restoreAllMocks();
});

function FreshQuery() {
  const { data } = useQuery({
    queryKey: ['active'],
    queryFn: () => Promise.resolve('已重新讀取'),
    initialData: '快取內容',
    staleTime: Infinity,
  });
  return <p>{data}</p>;
}

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return client;
}

describe('首頁路由', () => {
  it('進入 / 時顯示站名標題', async () => {
    renderAt('/');

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('OneShort');
  });

  // 前一個測試渲染的 DOM 要在測試結束後清掉，後面的測試才不會查到殘留的元素。
  // 這個測試必須排在上面的渲染測試之後：同一檔的測試依序執行，單獨執行時驗不到清除。
  it('開始時看不到前一個測試渲染的畫面', () => {
    expect(document.body.childElementCount).toBe(0);
  });

  it('大廳提供設定入口與保留在根版面的社群欄', async () => {
    renderAt('/');
    expect(await screen.findByRole('button', { name: '設定' })).toBeTruthy();
    expect(screen.getByRole('complementary', { name: '社群' })).toBeTruthy();
  });

  it('未知網址顯示獨立的 404，可以回到大廳', async () => {
    renderAt('/missing');
    expect(await screen.findByRole('heading', { name: '找不到這個頁面' })).toBeTruthy();
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: '回到大廳' }));
    expect(await screen.findByRole('heading', { name: '所有房間' })).toBeTruthy();
  });

  it('離線保留原頁，重新連線後使快取失效', async () => {
    const client = renderAt('/');
    const heading = await screen.findByRole('heading', { level: 1 });
    client.setQueryData(['lobby'], 'cached');
    render(
      <QueryClientProvider client={client}>
        <FreshQuery />
      </QueryClientProvider>,
    );
    expect(screen.getByText('快取內容')).toBeTruthy();
    const state = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    try {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      fireEvent(window, new Event('offline'));
      expect(screen.getByRole('status').textContent).toContain('目前離線');
      expect(screen.getByRole('heading', { level: 1 })).toBe(heading);
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      fireEvent(window, new Event('online'));
      expect(screen.queryByRole('status')).toBeNull();
      expect(await screen.findByText('已重新讀取')).toBeTruthy();
      await waitFor(() => {
        expect(client.getQueryState(['lobby'])?.isInvalidated).toBe(true);
      });
    } finally {
      if (state) Object.defineProperty(navigator, 'onLine', state);
      else Reflect.deleteProperty(navigator, 'onLine');
    }
  });
});
