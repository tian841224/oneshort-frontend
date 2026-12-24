import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { FakeSocket } from '../../mocks/fake-socket';
import { server } from '../../mocks/server';
import { createQueryClient } from '../../shared/api';
import { useRealtimeConnection } from '../../shared/realtime';
import { OnlineCount } from './index';

const url = 'http://localhost:8080/api/v3/stats/online';

function Page() {
  useRealtimeConnection();
  return <OnlineCount />;
}

function serve(count: number) {
  const read = vi.fn(() => HttpResponse.json({ online_count: count }));
  server.use(http.get(url, read));
  return read;
}

/** 4xx 不重試，讀取失敗的結果立即可見。 */
function fail() {
  const read = vi.fn(() =>
    HttpResponse.json(
      { code: 'REQUEST_RATE_LIMITED', status: 429, type: 'about:blank', title: '', detail: '' },
      { status: 429, headers: { 'Content-Type': 'application/problem+json' } },
    ),
  );
  server.use(http.get(url, read));
  return read;
}

function mount() {
  const client = createQueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  );
  return { client, ...view };
}

function announce(count: number) {
  act(() => {
    FakeSocket.last.emit('system.online_count', { online_count: count });
  });
}

it('顯示在線連線數，收到人數變動後直接更新，不再讀取', async () => {
  const read = serve(1284);
  const { container } = mount();
  await waitFor(() => {
    expect(container.textContent).toBe('1,284 在線連線');
  });
  FakeSocket.last.accept();
  announce(1285);
  announce(1286);
  await waitFor(() => {
    expect(container.textContent).toBe('1,286 在線連線');
  });
  announce(0);
  await waitFor(() => {
    expect(container.textContent).toBe('');
  });
  expect(read).toHaveBeenCalledOnce();
});

it('讀取中收到人數變動時，較晚抵達的舊結果不覆蓋新的人數', async () => {
  const pending: (() => void)[] = [];
  const started = vi.fn();
  server.use(
    http.get(url, async () => {
      started();
      await new Promise<void>((resolve) => pending.push(resolve));
      return HttpResponse.json({ online_count: 2 });
    }),
  );
  const { client, container } = mount();
  await waitFor(() => {
    expect(started).toHaveBeenCalledOnce();
  });
  FakeSocket.last.accept();
  announce(5);
  pending[0]?.();
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(container.textContent).toBe('5 在線連線');
});

it.each([
  ['人數為 0 ', () => serve(0)],
  ['讀取失敗', fail],
])('%s時不顯示數字，之後收到人數再顯示', async (_, respond) => {
  const read = respond();
  const { client, container } = mount();
  await waitFor(() => {
    expect(read).toHaveBeenCalledOnce();
    expect(client.isFetching()).toBe(0);
  });
  expect(container.textContent).toBe('');
  FakeSocket.last.accept();
  announce(3);
  await waitFor(() => {
    expect(container.textContent).toBe('3 在線連線');
  });
});

it('原本有數字、重讀失敗時，不保留可能過期的數字', async () => {
  serve(12);
  const { client, container } = mount();
  await waitFor(() => {
    expect(container.textContent).toBe('12 在線連線');
  });
  fail();
  void client.invalidateQueries();
  await waitFor(() => {
    expect(container.textContent).toBe('');
  });
});
