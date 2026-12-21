import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PropsWithChildren } from 'react';
import { expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import {
  base,
  created,
  guest,
  otherAccount,
  otherCharacter,
  renamed,
  member,
  problem,
} from '../fixtures';
import { type Entry, useIdentityFlow } from './use-identity-flow';

function setup() {
  const client = createQueryClient();
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  const { result } = renderHook(useIdentityFlow, { wrapper: Wrapper });
  return { result, resume: vi.fn() };
}

async function anonymous() {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  const flow = setup();
  await waitFor(() => {
    expect(flow.result.current.me.data).toBeNull();
  });
  return flow;
}

it('瀏覽不開啟視窗，取消後延遲抵達的建立結果不能接續原操作', async () => {
  const { result, resume } = await anonymous();
  expect(result.current.step).toBe('closed');
  act(() => {
    result.current.request(resume);
  });
  expect(result.current.step).toBe('choice');
  act(() => {
    result.current.chooseGuest();
  });
  expect(result.current.step).toBe('guest');
  const late = result.current.beginGuest();
  expect(late).toBeDefined();
  act(() => {
    result.current.cancel();
  });
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  act(() => {
    late?.(created);
  });
  expect(result.current.step).toBe('closed');
  expect(resume).not.toHaveBeenCalled();
  await waitFor(() => {
    expect(result.current.me.data).toEqual(guest);
  });
  expect(result.current.step).toBe('closed');
  expect(resume).not.toHaveBeenCalled();
});

it.each([guest, member])(
  '已有 $account.kind 身分直接交給來源處理，不再建立訪客',
  async (identity) => {
    server.use(http.get(base + '/me', () => HttpResponse.json(identity)));
    const { result, resume } = setup();
    await waitFor(() => {
      expect(result.current.me.data).toEqual(identity);
    });
    act(() => {
      result.current.request(resume);
    });
    expect(result.current.step).toBe('closed');
    expect(resume).toHaveBeenCalledExactlyOnceWith(identity);
  },
);

it('私訊入口直接建角，重讀確認後只把身分交回原操作一次', async () => {
  const { result, resume } = await anonymous();
  const another = vi.fn();
  act(() => {
    result.current.request(resume, 'guest');
  });
  expect(result.current.step).toBe('guest');
  act(() => {
    result.current.request(another);
  });
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  act(() => {
    result.current.beginGuest()?.(created);
  });
  expect(resume).not.toHaveBeenCalled();
  await waitFor(() => {
    expect(result.current.step).toBe('closed');
  });
  expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
  expect(another).not.toHaveBeenCalled();
});

it.each([
  { reason: '其他會員', current: member },
  { reason: '不同角色', current: otherCharacter },
  { reason: '不同帳號', current: otherAccount },
])('建立回應與重讀身分不符時中止接續（$reason）', async ({ current }) => {
  const { result, resume } = await anonymous();
  act(() => {
    result.current.request(resume, 'guest');
  });
  server.use(http.get(base + '/me', () => HttpResponse.json(current)));
  act(() => {
    result.current.beginGuest()?.(created);
  });
  await waitFor(() => {
    expect(result.current.step).toBe('changed');
  });
  expect(resume).not.toHaveBeenCalled();
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  notifySessionChanged();
  await waitFor(() => {
    expect(result.current.me.data).toEqual(guest);
  });
  expect(resume).not.toHaveBeenCalled();
});

it('建立成功後若仍未登入，只重試讀取身分，不重送建立', async () => {
  const { result, resume } = await anonymous();
  act(() => {
    result.current.request(resume, 'guest');
  });
  act(() => {
    result.current.beginGuest()?.(created);
  });
  await waitFor(() => {
    expect(result.current.step).toBe('unconfirmed');
  });
  expect(resume).not.toHaveBeenCalled();
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  act(() => {
    result.current.retry();
  });
  await waitFor(() => {
    expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
  });
  expect(result.current.step).toBe('closed');
});

it('尚未送出表單時若其他分頁已登入，不再建立訪客也不接續原操作', async () => {
  const { result, resume } = await anonymous();
  act(() => {
    result.current.request(resume, 'guest');
  });
  server.use(http.get(base + '/me', () => HttpResponse.json(member)));
  notifySessionChanged();
  await waitFor(() => {
    expect(result.current.me.data).toEqual(member);
  });
  expect(result.current.step).toBe('changed');
  expect(resume).not.toHaveBeenCalled();
});

async function signedInGuest() {
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  const flow = setup();
  await waitFor(() => {
    expect(flow.result.current.me.data).toEqual(guest);
  });
  return flow;
}

it.each([true, false])(
  '首次查詢期間收到身分變更通知（%s）時不得把操作交給新帳號',
  async (changed) => {
    let finish!: () => void;
    const wait = new Promise<void>((resolve) => {
      finish = resolve;
    });
    server.use(
      http.get(
        base + '/me',
        async () => {
          await wait;
          return changed ? problem(401, 'ACCESS_SESSION_REQUIRED') : HttpResponse.json(member);
        },
        { once: true },
      ),
      http.get(base + '/me', () => HttpResponse.json(member)),
    );
    const { result, resume } = setup();
    act(() => {
      result.current.request(resume);
      if (changed) notifySessionChanged();
    });
    expect(result.current.step).toBe('checking');
    expect(resume).not.toHaveBeenCalled();
    finish();
    await waitFor(() => {
      expect(result.current.me.data).toEqual(member);
    });
    if (changed) {
      expect(resume).not.toHaveBeenCalled();
      expect(result.current.step).toBe('changed');
    } else {
      expect(resume).toHaveBeenCalledExactlyOnceWith(member);
      expect(result.current.step).toBe('closed');
    }
  },
);

it.each([false, true])(
  '首次載入期間取得的入口在角色切換後失效（先改暱稱：%s）',
  async (renameFirst) => {
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    const { result, resume } = setup();
    const request = result.current.request;
    expect(result.current.me.data).toBeUndefined();
    await waitFor(() => {
      expect(result.current.me.data).toEqual(guest);
    });
    if (renameFirst) {
      server.use(http.get(base + '/me', () => HttpResponse.json(renamed)));
      await act(async () => {
        await result.current.me.refetch();
        request(resume);
      });
      expect(resume).toHaveBeenCalledExactlyOnceWith(renamed);
      expect(result.current.step).toBe('closed');
      resume.mockClear();
    }
    const current = renameFirst ? renamed : guest;
    const switched = {
      ...current,
      character: { ...current.character, id: otherCharacter.character.id },
    } satisfies components['schemas']['IdentityMeResponse'];
    server.use(http.get(base + '/me', () => HttpResponse.json(switched)));
    await act(async () => {
      await result.current.me.refetch();
      request(resume);
    });
    expect(resume).not.toHaveBeenCalled();
    expect(result.current.step).toBe('changed');
  },
);

it.each(['首次查詢中', '首次查詢已失敗'] as const)(
  '%s取得的舊入口，在身分通知清空查詢後不可接續到新帳號',
  async (when) => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const read = vi.fn(async () => {
      await pending;
      return HttpResponse.json(member);
    });
    const initial = vi.fn(async () => {
      if (when === '首次查詢中') await pending;
      return problem(403, 'ACCESS_MEMBER_REQUIRED');
    });
    server.use(http.get(base + '/me', initial, { once: true }), http.get(base + '/me', read));
    const { result, resume } = setup();
    await waitFor(() => {
      expect(initial).toHaveBeenCalledOnce();
      expect(result.current.me.isError).toBe(when === '首次查詢已失敗');
    });
    const request = result.current.request;
    notifySessionChanged();
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
      expect(result.current.me.isPending).toBe(true);
    });
    if (when === '首次查詢中') {
      act(() => {
        request(resume);
      });
    }
    finish();
    await waitFor(() => {
      expect(result.current.me.data).toEqual(member);
    });
    if (when === '首次查詢已失敗') {
      act(() => {
        request(resume);
      });
    }
    expect(resume).not.toHaveBeenCalled();
    expect(result.current.step).toBe('changed');
  },
);

it.each(['未登入', '原身分查詢失敗', '已登入且新回應早於操作抵達'] as const)(
  '身分通知清空快取後，仍由重讀中的畫面操作時不可交給新會員（%s）',
  async (before) => {
    server.use(http.get(base + '/me', () => problem(403, 'ACCESS_MEMBER_REQUIRED')));
    const { result, resume } =
      before === '未登入'
        ? await anonymous()
        : before === '原身分查詢失敗'
          ? setup()
          : await signedInGuest();
    await waitFor(() => {
      expect(result.current.me.isPending).toBe(false);
    });
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    server.use(
      http.get(base + '/me', async () => {
        await pending;
        return HttpResponse.json(member);
      }),
    );
    notifySessionChanged();
    await waitFor(() => {
      expect(result.current.me.data).toBeUndefined();
      expect(result.current.me.isFetching).toBe(true);
    });
    const request = result.current.request;
    if (before === '已登入且新回應早於操作抵達') {
      finish();
      await waitFor(() => {
        expect(result.current.me.data).toEqual(member);
      });
    }
    act(() => {
      request(resume);
    });
    finish();
    await waitFor(() => {
      expect(result.current.me.data).toEqual(member);
    });
    expect(resume).not.toHaveBeenCalled();
    expect(result.current.step).toBe('changed');
  },
);

it.each(['收到通知後立即操作', '操作中收到通知且舊查詢先完成'])(
  '合併身分事件期間%s，待重讀確認已換人後停止接續',
  async (when) => {
    const { result, resume } = await signedInGuest();
    const read = vi.fn(() => HttpResponse.json(member));
    vi.useFakeTimers();
    try {
      await act(async () => {
        if (when === '收到通知後立即操作') {
          notifySessionChanged();
          result.current.request(resume);
        } else {
          const old = result.current.me.refetch();
          result.current.request(resume);
          notifySessionChanged();
          await vi.advanceTimersByTimeAsync(50);
          expect((await old).data).toEqual(guest);
        }
      });
      server.use(http.get(base + '/me', read));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(49);
      });
      expect(read).not.toHaveBeenCalled();
      expect(resume).not.toHaveBeenCalled();
      expect(result.current.step).toBe('checking');
    } finally {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      vi.useRealTimers();
    }
    expect(read).toHaveBeenCalledOnce();
    expect(result.current.me.data).toEqual(member);
    expect(result.current.step).toBe('changed');
    expect(resume).not.toHaveBeenCalled();
  },
);

it.each(['立即', '等畫面更新後'] as const)(
  '離線重讀時%s發起操作，復線後若已切換角色就不接續',
  async (when) => {
    const { result, resume } = await signedInGuest();
    server.use(http.get(base + '/me', () => HttpResponse.json(otherCharacter)));
    onlineManager.setOnline(false);
    try {
      act(() => {
        void result.current.me.refetch();
        if (when === '立即') result.current.request(resume);
      });
      await waitFor(() => {
        expect(result.current.me.fetchStatus).toBe('paused');
      });
      if (when === '等畫面更新後') {
        act(() => {
          result.current.request(resume);
        });
      }
      expect(resume).not.toHaveBeenCalled();
      expect(result.current.step).toBe('checking');
      expect(result.current.canRetry).toBe(false);
    } finally {
      onlineManager.setOnline(true);
    }
    await waitFor(() => {
      expect(result.current.me.data).toEqual(otherCharacter);
    });
    expect(result.current.step).toBe('changed');
    expect(resume).not.toHaveBeenCalled();
  },
);

it('畫面更新前重讀已切換角色，仍從原畫面發起的操作不得接續', async () => {
  const { result, resume } = await signedInGuest();
  const request = result.current.request;
  server.use(http.get(base + '/me', () => HttpResponse.json(otherCharacter)));
  await act(async () => {
    await result.current.me.refetch();
    request(resume);
  });
  expect(resume).not.toHaveBeenCalled();
  expect(result.current.step).toBe('changed');
});

it('畫面更新前重讀已變更暱稱，從原畫面發起時直接接續最新資料', async () => {
  const { result, resume } = await signedInGuest();
  const request = result.current.request;
  server.use(http.get(base + '/me', () => HttpResponse.json(renamed)));
  await act(async () => {
    await result.current.me.refetch();
    request(resume);
  });
  expect(resume).toHaveBeenCalledExactlyOnceWith(renamed);
  expect(result.current.step).toBe('closed');
});

it('發起操作後重讀結果先於畫面更新抵達，仍使用最新資料接續一次', async () => {
  const { result, resume } = await signedInGuest();
  server.use(http.get(base + '/me', () => HttpResponse.json(renamed)));
  await act(async () => {
    const pending = result.current.me.refetch();
    result.current.request(resume);
    await pending;
  });
  expect(result.current.step).toBe('closed');
  expect(resume).toHaveBeenCalledExactlyOnceWith(renamed);
});

async function requestDuringRefresh(
  { result, resume }: ReturnType<typeof setup>,
  response: Response,
  entry: Entry = 'choice',
) {
  let finish!: () => void;
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.use(
    http.get(base + '/me', async () => {
      await wait;
      return response;
    }),
  );
  act(() => {
    void result.current.me.refetch();
  });
  await waitFor(() => {
    expect(result.current.me.isFetching).toBe(true);
  });
  act(() => {
    result.current.request(resume, entry);
  });
  expect(result.current.step).toBe('checking');
  expect(resume).not.toHaveBeenCalled();
  finish();
}

it.each([
  { reason: '帳號', current: otherAccount },
  { reason: '角色', current: otherCharacter },
  { reason: '目前角色已移除', current: { ...guest, character: null } },
  { reason: '身分類型', current: { ...guest, account: { ...guest.account, kind: 'MEMBER' } } },
])('背景重讀中發起的操作，身分改變就不接續（$reason）', async ({ current }) => {
  const flow = await signedInGuest();
  await requestDuringRefresh(flow, HttpResponse.json(current));
  const { result, resume } = flow;
  await waitFor(() => {
    expect(result.current.me.data).toEqual(current);
  });
  expect(result.current.step).toBe('changed');
  expect(resume).not.toHaveBeenCalled();
});

it('背景重讀後帳號與角色相同，只以最新角色資料接續一次', async () => {
  const flow = await signedInGuest();
  await requestDuringRefresh(flow, HttpResponse.json(renamed));
  await waitFor(() => {
    expect(flow.result.current.step).toBe('closed');
  });
  expect(flow.resume).toHaveBeenCalledExactlyOnceWith(renamed);
});

it.each(['choice', 'guest'] as const)('背景重讀後仍未登入，沿用原入口 %s', async (entry) => {
  const flow = await anonymous();
  await requestDuringRefresh(flow, problem(401, 'ACCESS_SESSION_REQUIRED'), entry);
  await waitFor(() => {
    expect(flow.result.current.step).toBe(entry);
  });
  expect(flow.resume).not.toHaveBeenCalled();
});
