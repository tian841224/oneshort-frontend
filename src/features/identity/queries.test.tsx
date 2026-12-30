import { focusManager, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../shared/api';
import {
  base,
  created,
  guest,
  member,
  otherAccount,
  pendingResponse,
  problem,
  profile,
  roles,
  serveMember,
} from './fixtures';
import {
  rereadIdentity,
  useConfirmAccount,
  useConfirmMember,
  useCreateGuest,
  useMe,
  useMemberWrite,
  useOwnCharacters,
  useSessionSync,
  useQuickAuth,
  useUpdatePin,
} from './queries';

afterEach(() => {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

function setup(client = createQueryClient()) {
  const expired = vi.fn<() => void>();
  const onFailure = vi.fn<() => void>();
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  const hook = renderHook(
    () => {
      useSessionSync(
        (reason) => {
          if (reason === 'expired') expired();
        },
        undefined,
        onFailure,
      );
      return {
        me: useMe(),
        account: useConfirmAccount(),
        confirm: useConfirmMember(),
        write: useMemberWrite(),
        guest: useCreateGuest(),
        quick: useQuickAuth(),
        pin: useUpdatePin(member.account.id),
      };
    },
    { wrapper: Wrapper },
  );
  return { ...hook, expired, onFailure, client, Wrapper };
}

function observeCharacters() {
  const { client, result, Wrapper } = setup();
  const own = renderHook(useOwnCharacters, { wrapper: Wrapper });
  return { client, result, names: () => own.result.current?.map((role) => role.name) };
}

it.each([true, false])(
  '一份會籍到達和另一份開始讀取同時發生，等身分核對完成才判定帳號（%s）',
  async (same) => {
    serveMember();
    const { result } = setup();
    await waitFor(() => {
      expect(result.current.me.isSuccess).toBe(true);
    });
    const check = pendingResponse();
    const read = vi.fn(() => check.promise);
    server.use(http.get(base + '/me', read));
    const completed = vi.fn();
    await act(async () => {
      const first = result.current.confirm(member.account.id);
      const next = result.current.account(member.account.id);
      void next.then(completed, completed);
      const both = Promise.allSettled([first, next]);
      try {
        await waitFor(() => {
          expect(read).toHaveBeenCalledOnce();
        });
        expect(completed).not.toHaveBeenCalled();
      } finally {
        check.resolve(HttpResponse.json(same ? member : otherAccount));
      }
      const outcome = await both;
      expect(outcome.map((item) => item.status)).toEqual(
        Array(2).fill(same ? 'fulfilled' : 'rejected'),
      );
    });
    expect(read).toHaveBeenCalledOnce();
  },
);

it('同一輪取得的公會詳情和名單先後完成解析，只送一次會員核對', async () => {
  serveMember();
  const { result } = setup();
  await waitFor(() => {
    expect(result.current.me.isSuccess).toBe(true);
  });
  const read = vi.fn(() => HttpResponse.json(member));
  server.use(http.get(base + '/me', read));
  await act(async () => {
    const detail = result.current.confirm(member.account.id);
    const response = HttpResponse.json({ account: member.account });
    expect(await response.json()).toEqual({ account: member.account });
    await Promise.all([detail, result.current.confirm(member.account.id)]);
  });
  expect(read).toHaveBeenCalledOnce();
});

it('已發出會員核對後才到的會籍回覆須再次核對，不能沿用上次的身分', async () => {
  serveMember();
  const { result } = setup();
  await waitFor(() => {
    expect(result.current.me.isSuccess).toBe(true);
  });
  const first = pendingResponse();
  const read = vi
    .fn<() => Response | Promise<Response>>(() => HttpResponse.json(otherAccount))
    .mockImplementationOnce(() => first.promise);
  server.use(http.get(base + '/me', read));
  await act(async () => {
    const earlier = result.current.confirm(member.account.id);
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    const later = result.current.confirm(member.account.id);
    first.resolve(HttpResponse.json(member));
    const results = await Promise.allSettled([earlier, later]);
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
  });
  expect(read).toHaveBeenCalledTimes(2);
});

it('同一會員連續核對會籍時不重讀已取得的角色清單', async () => {
  const { state, list } = serveMember();
  const { result, names, client } = observeCharacters();
  await waitFor(() => {
    expect(names()).toEqual(['星野凜', '青嵐']);
    expect(result.current.me.isFetching).toBe(false);
  });
  for (let i = 0; i < 2; i++) {
    const reply = pendingResponse();
    server.use(http.get(base + '/me', () => reply.promise, { once: true }));
    const checking = result.current.confirm(member.account.id);
    await waitFor(() => {
      expect(result.current.me.isFetching).toBe(true);
    });
    await act(async () => {
      reply.resolve(HttpResponse.json(state.me));
      await checking;
    });
    await waitFor(() => {
      expect(result.current.me.isFetching).toBe(false);
      expect(client.isFetching()).toBe(0);
    });
  }
  expect(names()).toEqual(['星野凜', '青嵐']);
  expect(list).toHaveBeenCalledOnce();
});

it('角色異動與恢復連線時仍重讀同一會員的角色清單', async () => {
  const { state } = serveMember();
  const { client, names } = observeCharacters();
  await waitFor(() => {
    expect(names()).toEqual(['星野凜', '青嵐']);
  });
  state.items = [roles.hoshino, roles.amane];
  await act(() => rereadIdentity(client));
  await waitFor(() => {
    expect(names()).toEqual(['星野凜', '雨音']);
  });
  act(() => {
    onlineManager.setOnline(false);
    state.items = [roles.hoshino];
    onlineManager.setOnline(true);
  });
  await waitFor(() => {
    expect(names()).toEqual(['星野凜']);
  });
});

it('核對時換人改讀新會員的角色清單，身分失效後清空', async () => {
  const { state, list } = serveMember();
  const { result, names } = observeCharacters();
  await waitFor(() => {
    expect(names()).toEqual(['星野凜', '青嵐']);
  });
  state.me = {
    ...state.me,
    account: { ...state.me.account, id: otherAccount.account.id },
    character: null,
  };
  state.items = [roles.amane];
  await act(async () => {
    await expect(result.current.confirm(member.account.id)).rejects.toMatchObject({
      status: 0,
    });
  });
  await waitFor(() => {
    expect(names()).toEqual(['雨音']);
  });
  state.signedIn = false;
  await act(async () => {
    await expect(result.current.confirm(otherAccount.account.id)).rejects.toMatchObject({
      status: 0,
    });
  });
  await waitFor(() => {
    expect(names()).toEqual([]);
  });
  expect(list).toHaveBeenCalledTimes(2);
});

it.each([true, false])(
  '同時核對多份會籍資料，依目前是否仍為原會員決定採用結果（%s）',
  async (same) => {
    server.use(http.get(base + '/me', () => HttpResponse.json(member)));
    const { result } = setup();
    await waitFor(() => {
      expect(result.current.me.isSuccess).toBe(true);
    });
    const read = vi.fn(() => HttpResponse.json(same ? member : guest));
    server.use(http.get(base + '/me', read));
    await act(async () => {
      const check = () => result.current.confirm(member.account.id);
      const outcomes = await Promise.allSettled([check(), check(), check()]);
      expect(outcomes.map((item) => item.status)).toEqual(
        Array(3).fill(same ? 'fulfilled' : 'rejected'),
      );
    });
    expect(read).toHaveBeenCalledOnce();
  },
);

it.each([true, false])(
  '寫入核對期間收到會籍回應，兩者各自重新核對帳號且只允許原會員送出（%s）',
  async (same) => {
    server.use(http.get(base + '/me', () => HttpResponse.json(member)));
    const { result, client } = setup();
    await waitFor(() => {
      expect(result.current.me.isSuccess).toBe(true);
    });
    const reply = pendingResponse();
    const read = vi
      .fn()
      .mockReturnValueOnce(reply.promise)
      .mockImplementation(() => HttpResponse.json(member));
    server.use(http.get(base + '/me', read));
    const send = vi.fn(() => Promise.resolve('完成'));
    await act(async () => {
      const writing = result.current.write(member.account.id, send);
      await waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
      });
      const checking = result.current.confirm(member.account.id);
      expect(send).not.toHaveBeenCalled();
      reply.resolve(HttpResponse.json(same ? member : guest));
      const [writeResult, readResult] = await Promise.allSettled([writing, checking]);
      expect(writeResult.status).toBe(same ? 'fulfilled' : 'rejected');
      expect(readResult.status).toBe(same ? 'fulfilled' : 'rejected');
    });
    expect(send).toHaveBeenCalledTimes(same ? 1 : 0);
    expect(read).toHaveBeenCalledTimes(same ? 2 : 1);
    if (!same) {
      await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
      await act(async () => {
        await expect(result.current.confirm(member.account.id)).resolves.toBeUndefined();
      });
      expect(read).toHaveBeenCalledTimes(3);
      expect(send).not.toHaveBeenCalled();
    }
  },
);

it.each([true, false])(
  '申請跨分頁鎖時開始重讀帳號，先放開鎖，重新核對原會員才寫入（%s）',
  async (same) => {
    server.use(http.get(base + '/me', () => HttpResponse.json(member)));
    const { result, client } = setup();
    await waitFor(() => {
      expect(result.current.me.isSuccess).toBe(true);
    });
    const read = vi.fn(() => HttpResponse.json(same ? member : guest));
    server.use(http.get(base + '/me', read));
    const request = navigator.locks.request.bind(navigator.locks);
    const lock = vi
      .spyOn(navigator.locks, 'request')
      .mockImplementationOnce((name, options, run) => {
        void client.invalidateQueries({ queryKey: ['identity', 'me'] });
        return request(name, options, run);
      });
    const send = vi.fn(() => Promise.resolve('完成'));
    try {
      await act(async () => {
        const writing = result.current.write(member.account.id, send);
        if (same) await expect(writing).resolves.toBe('完成');
        else await expect(writing).rejects.toMatchObject({ status: 0 });
      });
      expect(send).toHaveBeenCalledTimes(same ? 1 : 0);
      expect(read).toHaveBeenCalledTimes(same ? 2 : 1);
      expect(lock).toHaveBeenCalledTimes(2);
    } finally {
      lock.mockRestore();
    }
  },
);

it.each(['快速登入', '設定 PIN'])(
  '%s 前漏收另一分頁換人通知，核對後停止身分寫入',
  async (operation) => {
    const quick = operation === '快速登入';
    const post = vi.fn(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    server.use(
      http.get(base + '/me', () =>
        quick ? problem(401, 'ACCESS_SESSION_REQUIRED') : HttpResponse.json(member),
      ),
      http.post(base + '/auth/quick-login', post),
      http.put(base + '/me/pin', post),
    );
    const { result, client } = setup();
    await waitFor(() => {
      expect(result.current.me.isSuccess).toBe(true);
    });
    const changed = quick
      ? guest
      : { ...member, account: { ...member.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b1' } };
    server.use(http.get(base + '/me', () => HttpResponse.json(changed)));
    await act(async () => {
      const submit = quick
        ? result.current.quick.submit({ intent: 'login', account_name: 'OS9A', pin: '0123' })
        : result.current.pin.setUp('OS9A', '0123');
      await expect(submit).rejects.toMatchObject({
        detail: '無法確認目前的帳號，請重新整理後再試。',
      });
    });
    expect(post).not.toHaveBeenCalled();
    expect(client.getQueryData(['identity', 'me'])).toEqual(changed);
  },
);

it.each([
  ['503', () => problem(503, 'SYSTEM_INTERNAL_ERROR')],
  ['連線中斷', () => HttpResponse.error()],
] as const)('身分查詢遇到%s，自動重試耗盡才通知一次失敗', async (_label, response) => {
  vi.useFakeTimers();
  const read = vi.fn(response);
  server.use(http.get(base + '/me', read));
  const { result, onFailure } = setup();
  await act(() => vi.advanceTimersByTimeAsync(6500));
  expect(read).toHaveBeenCalledTimes(3);
  expect(result.current.me.isPending).toBe(true);
  expect(onFailure).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(read).toHaveBeenCalledTimes(4);
  expect(result.current.me.isError).toBe(true);
  expect(onFailure).toHaveBeenCalledOnce();
});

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
