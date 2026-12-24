import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeSocket } from '../../mocks/fake-socket';
import { createQueryClient, notifySessionChanged, onSessionEvent } from '../api';
import { emitSessionEvent } from '../api/session-events';
import { useRealtimeConnection, useRealtimeEvent, useRealtimePaused } from './index';

const read = vi.fn(() => Promise.resolve('資料'));
const received = vi.fn();

function Page({ label = '一' }: { label?: string }) {
  useRealtimeConnection();
  useRealtimeEvent('system.online_count', ({ data }) => {
    received(label, data.online_count);
  });
  useQuery({ queryKey: ['page'], queryFn: read });
  return <p>{useRealtimePaused() ? '已暫停' : '更新中'}</p>;
}

function mount() {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<Page />, { wrapper });
}

function advance(ms: number) {
  return act(() => vi.advanceTimersByTimeAsync(ms));
}

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  read.mockClear();
  received.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('掛載時連到設定的網址，卸載時關閉', () => {
  const { unmount } = mount();
  expect(FakeSocket.opened).toHaveLength(1);
  expect(FakeSocket.last.url).toBe('ws://localhost:8080/ws');
  unmount();
  expect(FakeSocket.last.readyState).toBe(FakeSocket.CLOSED);
});

it.each(['changed', 'expired'] as const)(
  '身分事件 %s 換一條連線，會員限定提示不影響連線',
  async (reason) => {
    mount();
    FakeSocket.last.accept();
    emitSessionEvent('member-required');
    await advance(100);
    expect(FakeSocket.opened).toHaveLength(1);
    emitSessionEvent(reason);
    await advance(100);
    expect(FakeSocket.opened).toHaveLength(2);
  },
);

it('以 4401 關閉時通知身分變更一次，只換一次連線', async () => {
  const identity = vi.fn();
  const stop = onSessionEvent(identity);
  mount();
  FakeSocket.last.accept();
  FakeSocket.last.drop(4401);
  await advance(1000);
  expect(FakeSocket.opened).toHaveLength(2);
  FakeSocket.last.accept();
  await advance(30_000);
  stop();
  expect(FakeSocket.opened).toHaveLength(2);
  expect(identity.mock.calls.map(([reason]) => reason as string)).toEqual(['changed']);
});

it('卸載後身分變更不再連線', async () => {
  mount().unmount();
  notifySessionChanged();
  await advance(1000);
  expect(FakeSocket.opened).toHaveLength(1);
});

it('重連後 5 秒內重讀目前畫面的資料', async () => {
  mount();
  await advance(0);
  FakeSocket.last.accept();
  await advance(30_000);
  expect(read).toHaveBeenCalledOnce();
  FakeSocket.last.drop();
  await advance(1000);
  FakeSocket.last.accept();
  await advance(5000);
  expect(read).toHaveBeenCalledTimes(2);
});

it('重連後的重讀不取消進行中的讀取', async () => {
  const finish: ((value: string) => void)[] = [];
  const signals: AbortSignal[] = [];
  const client = createQueryClient();
  function Slow() {
    useRealtimeConnection();
    const { data } = useQuery({
      queryKey: ['slow'],
      queryFn: ({ signal }) => {
        signals.push(signal);
        return new Promise<string>((resolve) => finish.push(resolve));
      },
    });
    return <p>{data}</p>;
  }
  render(
    <QueryClientProvider client={client}>
      <Slow />
    </QueryClientProvider>,
  );
  FakeSocket.last.accept();
  finish[0]?.('舊資料');
  await advance(0);
  // 已有資料、正在重讀時才可能被取消。
  void client.invalidateQueries({ queryKey: ['slow'] });
  FakeSocket.last.drop();
  await advance(1000);
  FakeSocket.last.accept();
  await advance(5000);
  expect(signals.map(({ aborted }) => aborted)).toEqual([false, false]);
  finish[1]?.('新資料');
  await advance(0);
  expect(screen.getByText('新資料')).toBeTruthy();
});

it('離線時不重連，恢復連線後立即換一條連線', async () => {
  mount();
  FakeSocket.last.accept();
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  FakeSocket.last.drop();
  await advance(60_000);
  expect(FakeSocket.opened).toHaveLength(1);
  online.mockReturnValue(true);
  window.dispatchEvent(new Event('online'));
  expect(FakeSocket.opened).toHaveLength(2);
});

it('連續失敗後提示暫停，背景分頁不再重連，回到前景時再試並於連上後取消提示', async () => {
  mount();
  setVisibility('hidden');
  for (let count = 0; count < 5; count++) {
    act(() => {
      FakeSocket.last.drop();
    });
    await advance(60_000);
  }
  expect(screen.getByText('已暫停')).toBeTruthy();
  expect(FakeSocket.opened).toHaveLength(5);
  setVisibility('visible');
  expect(FakeSocket.opened).toHaveLength(6);
  act(() => {
    FakeSocket.last.accept();
  });
  expect(screen.getByText('更新中')).toBeTruthy();
});

it('事件交給最新一次渲染的處理器，卸載後不再收到', () => {
  const { rerender, unmount } = mount();
  FakeSocket.last.accept();
  const socket = FakeSocket.last;
  rerender(<Page label="二" />);
  socket.emit('system.online_count', { online_count: 7 });
  expect(received.mock.calls).toEqual([['二', 7]]);
  unmount();
  socket.emit('system.online_count', { online_count: 8 });
  expect(received).toHaveBeenCalledOnce();
});
