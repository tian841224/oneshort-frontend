import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { FakeSocket } from '../mocks/fake-socket';
import { server } from '../mocks/server';
import { guest, member } from '../features/identity/fixtures';
import { routeTree } from '../routeTree.gen';
import { createQueryClient, notifySessionChanged } from '../shared/api';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('公開大廳讀取目前身分，匿名也可瀏覽，不自動開啟視窗或建立訪客', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const read = vi.fn(() =>
    HttpResponse.json(
      {
        code: 'ACCESS_SESSION_REQUIRED',
        status: 401,
        type: 'about:blank',
        title: '需要登入',
        detail: '',
      },
      { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
    ),
  );
  const create = vi.fn(() => new HttpResponse(null, { status: 400 }));
  server.use(
    http.get('http://localhost:8080/api/v3/me', read),
    http.post('http://localhost:8080/api/v3/guest-sessions', create),
    http.get('http://localhost:8080/api/v3/me/characters', () =>
      HttpResponse.json({ items: [], next_cursor: null }),
    ),
  );
  const client = createQueryClient();
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: '所有房間' });
  await waitFor(() => {
    expect(read).toHaveBeenCalledOnce();
    expect(client.isFetching()).toBe(0);
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(create).not.toHaveBeenCalled();
  const header = within(screen.getByRole('banner'));
  const login = header.getByRole('button', { name: '登入' });
  expect(login.getAttribute('aria-haspopup')).toBe('dialog');
  fireEvent.click(login);
  expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(document.activeElement).toBe(login);
  expect(router.state.location.href).toBe('/');
  expect(create).not.toHaveBeenCalled();
  server.use(http.get('http://localhost:8080/api/v3/me', () => HttpResponse.json(guest)));
  notifySessionChanged();
  await header.findByText('雨音');
  expect(header.queryByRole('button', { name: '登入' })).toBeNull();
  server.use(http.get('http://localhost:8080/api/v3/me', () => HttpResponse.json(member)));
  notifySessionChanged();
  await header.findByText('會員');
  expect(header.queryByText('雨音')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('頂列顯示在線人數，即時更新連續失敗時提示暫停，離線時改為離線提示', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get('http://localhost:8080/api/v3/me', () => HttpResponse.json(guest)),
    http.get('http://localhost:8080/api/v3/stats/online', () =>
      HttpResponse.json({ online_count: 1284 }),
    ),
  );
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(screen.getByRole('banner').textContent).toContain('1,284 在線連線');
  });
  expect(screen.queryByRole('status')).toBeNull();
  for (let count = 0; count < 5; count++) {
    await act(async () => {
      FakeSocket.last.drop();
      await vi.advanceTimersByTimeAsync(30_000);
    });
  }
  expect(screen.getByRole('status').textContent).toBe('開啟的分頁過多，即時更新已暫停');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  act(() => {
    window.dispatchEvent(new Event('offline'));
  });
  expect(screen.getByRole('status').textContent).toContain('目前離線');
});
