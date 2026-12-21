import { focusManager, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../shared/api';
import { base, created, guest, member, problem, profile } from './fixtures';
import { useCreateGuest, useMe, useSessionSync } from './queries';

afterEach(() => {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

function setup(client = createQueryClient()) {
  const expired = vi.fn<() => void>();
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  const hook = renderHook(
    () => {
      useSessionSync((reason) => {
        if (reason === 'expired') expired();
      });
      return { me: useMe(), guest: useCreateGuest() };
    },
    { wrapper: Wrapper },
  );
  return { ...hook, expired, client };
}

it('身分被限流時重掛、聚焦、重連都不重送，session 事件清除舊資料但保留期限', async () => {
  vi.useFakeTimers();
  const read = vi
    .fn<() => Response>()
    .mockReturnValueOnce(HttpResponse.json(guest))
    .mockImplementationOnce(() => {
      const limit = problem(429, 'REQUEST_RATE_LIMITED');
      limit.headers.set('Retry-After', '600');
      return limit;
    })
    .mockImplementation(() => HttpResponse.json(member));
  server.use(http.get(base + '/me', read));
  const first = setup();
  const tick = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  await tick(50);
  expect(first.result.current.me.data).toEqual(guest);
  expect(first.result.current.me.error).toBeNull();
  act(() => {
    void first.result.current.me.refetch();
  });
  await tick(50);
  await tick(50);
  expect(read).toHaveBeenCalledTimes(2);
  expect(first.result.current.me.error).toMatchObject({ status: 429 });
  first.unmount();
  await tick(301_000);
  const second = setup(first.client);
  await tick(50);
  expect(read).toHaveBeenCalledTimes(2);
  focusManager.setFocused(false);
  onlineManager.setOnline(false);
  focusManager.setFocused(true);
  onlineManager.setOnline(true);
  await tick(50);
  expect(read).toHaveBeenCalledTimes(2);
  notifySessionChanged();
  await tick(150);
  expect(read).toHaveBeenCalledTimes(2);
  expect(second.result.current.me.data).toBeUndefined();
  expect(second.result.current.me.error).toMatchObject({ status: 429 });
  await tick(299_000);
  expect(read).toHaveBeenCalledTimes(2);
  notifySessionChanged();
  await tick(150);
  expect(read).toHaveBeenCalledTimes(3);
  expect(second.result.current.me.data).toEqual(member);
});

it('匿名讀取只回傳未登入，不發出額外的 session 事件或建立訪客', async () => {
  vi.useFakeTimers();
  const read = vi.fn(() => problem(401, 'ACCESS_SESSION_REQUIRED'));
  const post = vi.fn(() => HttpResponse.json(created));
  server.use(http.get(base + '/me', read), http.post(base + '/guest-sessions', post));
  const { result, expired } = setup();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(result.current.me.data).toBeNull();
  expect(read).toHaveBeenCalledOnce();
  expect(post).not.toHaveBeenCalled();
  expect(expired).not.toHaveBeenCalled();
});

it('其他 401 保留錯誤碼，不能讓使用者以為未登入', async () => {
  server.use(http.get(base + '/me', () => problem(401, 'IDENTITY_INVALID_CREDENTIALS')));
  const { result, expired } = setup();
  await waitFor(() => {
    expect(result.current.me.error).toMatchObject({
      status: 401,
      code: 'IDENTITY_INVALID_CREDENTIALS',
    });
  });
  expect(result.current.me.data).toBeUndefined();
  expect(expired).not.toHaveBeenCalled();
});

it('建立訪客只傳送三個欄位，依 session 事件重讀完整身分', async () => {
  let current = false;
  let body: unknown;
  let key: string | null | undefined;
  const read = vi.fn(() =>
    current ? HttpResponse.json(guest) : problem(401, 'ACCESS_SESSION_REQUIRED'),
  );
  server.use(
    http.get(base + '/me', read),
    http.post(base + '/guest-sessions', async ({ request }) => {
      body = await request.json();
      key = request.headers.get('Idempotency-Key');
      current = true;
      return HttpResponse.json(created, {
        status: 201,
        headers: { 'X-Oneshort-Session': 'changed' },
      });
    }),
  );
  const { result, expired } = setup();
  await waitFor(() => {
    expect(result.current.me.data).toBeNull();
  });
  act(() => {
    result.current.guest.mutate(profile);
  });
  await waitFor(() => {
    expect(result.current.me.data).toEqual(guest);
  });
  expect(result.current.guest.data).toEqual(created);
  expect(body).toEqual(profile);
  expect(key).toBeNull();
  expect(read).toHaveBeenCalledTimes(2);
  expect(expired).not.toHaveBeenCalled();
});

it('合併身分變更通知，重讀時先移除舊身分，保留沒有目前角色的會員', async () => {
  let finish!: (value: Response) => void;
  const response = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const read = vi
    .fn<() => Response | Promise<Response>>()
    .mockReturnValueOnce(HttpResponse.json(guest))
    .mockReturnValue(response);
  server.use(http.get(base + '/me', read));
  const { result, expired } = setup();
  await waitFor(() => {
    expect(result.current.me.data).toEqual(guest);
  });
  notifySessionChanged();
  notifySessionChanged();
  await waitFor(() => {
    expect(result.current.me.isPending).toBe(true);
  });
  expect(result.current.me.data).toBeUndefined();
  finish(HttpResponse.json(member));
  await waitFor(() => {
    expect(result.current.me.data).toEqual(member);
  });
  expect(read).toHaveBeenCalledTimes(2);
  expect(expired).not.toHaveBeenCalled();
});

it('建立時身分已變更則重讀，絕不自動重送', async () => {
  const read = vi
    .fn<() => Response>()
    .mockReturnValueOnce(problem(401, 'ACCESS_SESSION_REQUIRED'))
    .mockImplementation(() => HttpResponse.json(member));
  const post = vi.fn(() => problem(409, 'IDENTITY_ALREADY_AUTHENTICATED'));
  server.use(http.get(base + '/me', read), http.post(base + '/guest-sessions', post));
  const { result } = setup();
  await waitFor(() => {
    expect(result.current.me.data).toBeNull();
  });
  act(() => {
    result.current.guest.mutate(profile);
  });
  await waitFor(() => {
    expect(result.current.me.data).toEqual(member);
  });
  expect(result.current.guest.error).toMatchObject({ code: 'IDENTITY_ALREADY_AUTHENTICATED' });
  expect(post).toHaveBeenCalledOnce();
});

it('寫入途中過期才通知引導登入，重新讀取匿名狀態不重複開啟', async () => {
  vi.useFakeTimers();
  const read = vi.fn(() => problem(401, 'ACCESS_SESSION_REQUIRED'));
  server.use(
    http.get(base + '/me', read),
    http.post(base + '/guest-sessions', () => problem(401, 'ACCESS_SESSION_REQUIRED')),
  );
  const { result, expired } = setup();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  act(() => {
    result.current.guest.mutate(profile);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(expired).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledTimes(2);
  expect(result.current.me.data).toBeNull();
});
