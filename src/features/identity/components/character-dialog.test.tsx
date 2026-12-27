import { focusManager, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import { AppShell } from '../../../shared/ui/app-shell';
import {
  base,
  guest,
  member,
  otherAccount,
  otherCharacter,
  pendingResponse,
  problem,
} from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const url = base + '/me/characters';
const role = {
  ...guest.character,
  name: '星野凜',
  player_code: 'AB123456',
  level: 156,
  is_active: true,
  is_primary: true,
  created_at: '2026-12-22T05:12:00Z',
} satisfies components['schemas']['IdentityCharacterResponse'];
const assigned = {
  ...member,
  character: {
    ...guest.character,
    name: role.name,
    level: role.level,
    player_code: role.player_code,
  },
};
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });

async function setup(me: typeof member = member, withShell = false) {
  const client = createQueryClient();
  const makeList = () =>
    HttpResponse.json({ items: me.character ? [role] : [], next_cursor: null });
  const list = vi.fn<() => Response | Promise<Response>>(() => makeList());
  const current = vi.fn(() => HttpResponse.json(me));
  const patch = vi.fn(() => HttpResponse.error());
  const create = vi.fn<(data: unknown, key: string | null) => Response | Promise<Response>>(() => {
    me = assigned;
    return HttpResponse.json(role, { status: 201 });
  });
  server.use(
    http.get(base + '/me', current),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
    ),
    http.get(url, list),
    http.post(url, async ({ request }) =>
      create(await request.json(), request.headers.get('Idempotency-Key')),
    ),
    http.patch(base + '/me/session', patch),
  );
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        {withShell ? (
          <AppShell panel={() => null} account={<IdentityEntry />}>
            {null}
          </AppShell>
        ) : (
          <IdentityEntry />
        )}
      </IdentityProvider>
    </QueryClientProvider>,
  );
  const trigger = await screen.findByRole('button', { name: me.character ? /星野凜/ : '會員' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(list).not.toHaveBeenCalled();
  if (!me.character) fireEvent.click(trigger);
  return { current, create, list, patch, client };
}

const trigger = () => button(/^會員/);
const current = () => screen.queryByRole('button', { name: /星野凜.*目前$/ });

async function fillFirst() {
  fireEvent.click(button('建立角色'));
  await screen.findByRole('option', { name: '初心者' });
  fill('角色名稱', '星野凜');
  fill('職業', '0');
  fill('等級', '156');
  expect(button('建立角色').disabled).toBe(true);
  fill('角色代碼', ' ab123456 ');
  await waitFor(() => {
    expect(button('建立角色').disabled).toBe(false);
  });
}

async function open() {
  const state = await setup();
  await fillFirst();
  return state;
}

it('建立第一隻角色只送角色資料，成功重讀身分和清單，不另切換主角色', async () => {
  const { current, create, list, patch } = await open();
  expect(screen.queryByLabelText('登入帳號')).toBeNull();
  expect(screen.queryByText(/僅本人可見|僅你本人可見/)).toBeNull();
  fireEvent.click(button('建立角色'));
  const panel = within(await screen.findByRole('dialog', { name: '角色清單' }));
  await panel.findByText('#AB123456');
  expect(panel.getByText('星野凜')).toBeTruthy();
  expect(panel.getByText('主角色')).toBeTruthy();
  expect(panel.getByText('目前角色')).toBeTruthy();
  expect(create).toHaveBeenCalledExactlyOnceWith(
    { name: '星野凜', job_class_id: 0, level: 156, player_code: 'AB123456' },
    expect.stringMatching(/^[0-9a-f-]{36}$/),
  );
  expect(current).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalled();
  expect(patch).not.toHaveBeenCalled();
  fireEvent.click(button('完成'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button(/星野凜.*#AB123456/)).toBeTruthy();
});

it.each([true, false])(
  '建角回應前已讀到角色，必須核對建角結果再顯示清單，符合 %s',
  async (same) => {
    const { create, client, list } = await open();
    const gate = pendingResponse();
    create.mockImplementationOnce(() => gate.promise);
    fireEvent.click(button('建立角色'));
    await waitFor(() => {
      expect(create).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me', () => HttpResponse.json(assigned)));
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    expect(screen.getByRole('dialog', { name: '建立角色' })).toBeTruthy();
    expect(list).not.toHaveBeenCalled();
    const result = same ? role : { ...role, id: otherCharacter.character.id };
    gate.resolve(HttpResponse.json(result, { status: 201 }));
    await screen.findByRole('dialog', { name: same ? '角色清單' : '身分已變更' });
    expect(create).toHaveBeenCalledOnce();
    expect(list).toHaveBeenCalledTimes(same ? 1 : 0);
  },
);

it('角色代碼重複保留表單，修正後換一把冪等鍵；網路錯誤沿用原鍵且不自動重送', async () => {
  const { create } = await open();
  create
    .mockImplementationOnce(() => problem(409, 'IDENTITY_PLAYER_CODE_TAKEN'))
    .mockImplementationOnce(() => HttpResponse.error());
  fireEvent.click(button('建立角色'));
  await screen.findByText('這個角色代碼已被使用，請換一組。');
  expect(input('角色代碼').getAttribute('aria-invalid')).toBe('true');
  expect(input('角色名稱').value).toBe('星野凜');
  expect(input('等級').value).toBe('156');
  expect(button('建立角色').disabled).toBe(true);
  fill('角色代碼', 'abc1234');
  await waitFor(() => {
    expect(button('建立角色').disabled).toBe(false);
  });
  fireEvent.click(button('建立角色'));
  await screen.findByText(/無法連線到伺服器/);
  expect(create).toHaveBeenCalledTimes(2);
  expect(create.mock.calls[0]?.[1]).not.toBe(create.mock.calls[1]?.[1]);
  fireEvent.click(button('建立角色'));
  await screen.findByRole('dialog', { name: '角色清單' });
  expect(create.mock.calls[2]?.[1]).toBe(create.mock.calls[1]?.[1]);
  expect(create.mock.calls[2]?.[0]).toMatchObject({ player_code: 'ABC1234' });
});

it('會員選單的角色讀取失敗可重試，無代碼角色只顯示名稱', async () => {
  const { list, create } = await setup(assigned);
  list
    .mockImplementationOnce(() => problem(403, 'ACCESS_MEMBER_REQUIRED'))
    .mockImplementationOnce(() =>
      HttpResponse.json({
        items: [
          role,
          {
            ...role,
            name: '雨音',
            id: '01a23ecd-c647-7234-ba54-08e800177600',
            player_code: null,
            is_primary: false,
          },
        ],
        next_cursor: null,
      }),
    );
  fireEvent.click(trigger());
  expect(current()).toBeTruthy();
  await screen.findByRole('alert');
  fireEvent.click(button('重試'));
  const other = await screen.findByRole('button', { name: /^編輯雨音/ });
  expect(other.textContent).not.toContain('#');
  expect(current()?.textContent).toContain('#AB123456');
  expect(screen.queryByRole('button', { name: '建立角色' })).toBeNull();
  expect(list).toHaveBeenCalledTimes(2);
  expect(create).not.toHaveBeenCalled();
});

it('會員建角填寫期間換帳號就丟棄原表單，不對下一個帳號送出', async () => {
  const { create } = await open();
  server.use(
    http.get(base + '/me', () =>
      HttpResponse.json({ ...member, account: { ...otherAccount.account, kind: 'MEMBER' } }),
    ),
  );
  notifySessionChanged();
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: '建立角色' })).toBeNull();
  });
  expect(screen.queryByLabelText('角色名稱')).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

it.each(['IDEMPOTENCY_KEY_MISMATCH', 'REQUEST_IN_PROGRESS'] as const)(
  '建立角色收到 %s 時重讀會員及清單，不自動再建立',
  async (code) => {
    const { create, list, current } = await open();
    create.mockImplementationOnce(() => problem(409, code));
    fireEvent.click(button('建立角色'));
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(1);
    });
    expect(current).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledOnce();
    expect(input('角色名稱').value).toBe('星野凜');
    await screen.findByRole('alert');
  },
);

it.each(['IDEMPOTENCY_KEY_MISMATCH', 'REQUEST_IN_PROGRESS'] as const)(
  '背景重讀期間收到 %s 仍核對原會員和清單，失敗只允許重讀',
  async (code) => {
    const { create, list, current, client } = await open();
    const write = pendingResponse();
    const read = pendingResponse();
    create.mockImplementationOnce(() => write.promise);
    list.mockImplementationOnce(() => problem(403, 'ACCESS_MEMBER_REQUIRED'));
    fireEvent.click(button('建立角色'));
    await waitFor(() => {
      expect(create).toHaveBeenCalledOnce();
    });
    const started = vi.fn(() => read.promise);
    server.use(http.get(base + '/me', started));
    const background = client.invalidateQueries({ queryKey: ['identity', 'me'] });
    await waitFor(() => {
      expect(started).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me', current));
    await act(async () => {
      write.resolve(problem(409, code));
      await write.promise;
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    read.resolve(HttpResponse.json(member));
    await background;
    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
    });
    expect(button('建立角色').disabled).toBe(true);
    fireEvent.click(await screen.findByRole('button', { name: '重試' }));
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
      expect(button('建立角色').disabled).toBe(false);
    });
    expect(create).toHaveBeenCalledOnce();
    expect(input('角色名稱').value).toBe('星野凜');
    fireEvent.click(button('建立角色'));
    await screen.findByText('目前角色');
    expect(create.mock.calls[0]?.[1] === create.mock.calls[1]?.[1]).toBe(
      code === 'REQUEST_IN_PROGRESS',
    );
  },
);

it('前次建角已成功但回應遺失，重讀後關閉視窗不能再建第一隻', async () => {
  const { create, list } = await open();
  create.mockImplementationOnce(() => {
    server.use(http.get(base + '/me', () => HttpResponse.json(assigned)));
    return HttpResponse.error();
  });
  list.mockImplementation(() => HttpResponse.json({ items: [role], next_cursor: null }));
  fireEvent.click(button('建立角色'));
  await screen.findByRole('button', { name: /星野凜.*#AB123456/ });
  await waitFor(() => {
    expect(list).toHaveBeenCalledOnce();
  });
  fireEvent.click(button('關閉'));
  fireEvent.click(trigger());
  expect(current()).toBeTruthy();
  expect(screen.queryByRole('button', { name: '建立角色' })).toBeNull();
  expect(create).toHaveBeenCalledOnce();
});

it('網路中斷後關閉再開建角，同一會員手動重送沿用原鍵', async () => {
  const { create, list } = await open();
  create.mockImplementationOnce(() => HttpResponse.error());
  fireEvent.click(button('建立角色'));
  await waitFor(() => {
    expect(list).toHaveBeenCalledOnce();
    expect(button('建立角色').disabled).toBe(false);
  });
  fireEvent.click(button('取消'));
  fireEvent.click(button('會員'));
  await fillFirst();
  fireEvent.click(button('建立角色'));
  await screen.findByText('目前角色');
  expect(create).toHaveBeenCalledTimes(2);
  expect(create.mock.calls[1]?.[1]).toBe(create.mock.calls[0]?.[1]);
});

it.each(['中斷', '不完整', '空白'])(
  '收到建角 201 標頭後本文%s，關閉再開重試仍保留原鍵',
  async (state) => {
    const { create, list, current } = await open();
    let interrupt!: () => void;
    create.mockImplementationOnce(() => {
      if (state !== '中斷')
        return new Response(state === '空白' ? '' : '{"id":', {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"id":'));
          interrupt = () => {
            controller.error(new TypeError('連線中斷'));
          };
        },
      });
      return new Response(stream, {
        status: 201,
        headers: { 'Content-Type': 'application/json', 'Content-Length': '380' },
      });
    });
    fireEvent.click(button('建立角色'));
    await waitFor(() => {
      expect(create).toHaveBeenCalledOnce();
    });
    if (state === '中斷') interrupt();
    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
      expect(button('建立角色').disabled).toBe(false);
    });
    expect(current).toHaveBeenCalledTimes(2);
    fireEvent.click(button('取消'));
    fireEvent.click(button('會員'));
    await fillFirst();
    fireEvent.click(button('建立角色'));
    await screen.findByText('目前角色');
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]?.[1]).toBe(create.mock.calls[0]?.[1]);
  },
);

it.each([true, false])(
  '建角 503 後只可重試核對，手動重送依重放標頭選鍵，重放 %s',
  async (replayed) => {
    const { create, list, current } = await open();
    const unavailable = problem(503, 'SYSTEM_INTERNAL_ERROR');
    if (replayed) unavailable.headers.set('Idempotent-Replayed', 'true');
    create.mockImplementationOnce(() => unavailable);
    list.mockImplementationOnce(() => problem(403, 'ACCESS_MEMBER_REQUIRED'));
    fireEvent.click(button('建立角色'));
    const retry = await screen.findByRole('button', { name: '重試' });
    expect(current).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenCalledOnce();
    expect(button('建立角色').disabled).toBe(true);
    fireEvent.click(retry);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
      expect(button('建立角色').disabled).toBe(false);
    });
    expect(create).toHaveBeenCalledOnce();
    fireEvent.click(button('建立角色'));
    await screen.findByText('目前角色');
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]?.[1] === create.mock.calls[0]?.[1]).toBe(!replayed);
  },
);

it('首次建角等待清單，讀取失敗或未列新角色時只能重試或關閉', async () => {
  const { create, list } = await open();
  const gate = pendingResponse();
  list
    .mockImplementationOnce(() => gate.promise)
    .mockImplementationOnce(() =>
      HttpResponse.json({
        items: [{ ...role, id: otherCharacter.character.id }],
        next_cursor: null,
      }),
    );
  fireEvent.click(button('建立角色'));
  await screen.findByText('正在載入角色…');
  expect(button('完成').disabled).toBe(true);
  expect(button('關閉').disabled).toBe(false);
  gate.resolve(problem(403, 'ACCESS_MEMBER_REQUIRED'));
  await screen.findByRole('alert');
  expect(button('完成').disabled).toBe(true);
  fireEvent.click(button('重試'));
  await screen.findByText('清單尚未顯示新角色，請重新讀取。');
  expect(button('完成').disabled).toBe(true);
  fireEvent.click(button('重試'));
  await screen.findByText('目前角色');
  expect(button('完成').disabled).toBe(false);
  expect(create).toHaveBeenCalledOnce();
});

it('選單已讀過空清單時，建角後等待新清單期間不誤報缺少新角色', async () => {
  const { list } = await setup();
  await screen.findByText('尚未建立角色');
  await fillFirst();
  const gate = pendingResponse();
  list.mockImplementationOnce(() => gate.promise);
  const alerts: string[] = [];
  const observer = new MutationObserver(() => {
    alerts.push(...screen.queryAllByRole('alert').map((item) => item.textContent));
  });
  observer.observe(document.body, { childList: true, subtree: true });
  fireEvent.click(button('建立角色'));
  await screen.findByRole('dialog', { name: '角色清單' });
  await waitFor(() => {
    expect(list).toHaveBeenCalledTimes(2);
  });
  gate.resolve(HttpResponse.json({ items: [role], next_cursor: null }));
  await screen.findByText('目前角色');
  observer.disconnect();
  expect(alerts).toEqual([]);
});

function limited() {
  const response = problem(429, 'REQUEST_RATE_LIMITED');
  response.headers.set('Retry-After', '3');
  return response;
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

it('建角衝突後換了會員，不讀取新帳號的角色清單', async () => {
  const { create, list } = await open();
  create.mockImplementationOnce(() => {
    server.use(
      http.get(base + '/me', () =>
        HttpResponse.json({
          ...member,
          account: { ...otherAccount.account, kind: 'MEMBER' },
        }),
      ),
    );
    return problem(409, 'REQUEST_IN_PROGRESS');
  });
  fireEvent.click(button('建立角色'));
  await screen.findByRole('dialog', { name: '身分已變更' });
  expect(list).not.toHaveBeenCalled();
  expect(create).toHaveBeenCalledOnce();
});

it('核對時清單先出現角色，須再讀會員且不能重送', async () => {
  const { create, list } = await open();
  create.mockImplementationOnce(() => HttpResponse.error());
  list.mockImplementationOnce(() => {
    server.use(http.get(base + '/me', () => HttpResponse.json(assigned)));
    return HttpResponse.json({ items: [role], next_cursor: null });
  });
  fireEvent.click(button('建立角色'));
  await screen.findByRole('dialog', { name: '身分已變更' });
  expect(screen.queryByLabelText('角色名稱')).toBeNull();
  expect(list).toHaveBeenCalledOnce();
  expect(create).toHaveBeenCalledOnce();
});

it('核對清單被限流時，重開仍要等到可重讀且確認無角色才允許送出', async () => {
  const { create, list } = await open();
  create.mockImplementationOnce(() => problem(409, 'IDEMPOTENCY_KEY_MISMATCH'));
  list.mockImplementationOnce(limited);
  vi.useFakeTimers();
  try {
    fireEvent.click(button('建立角色'));
    await advance(100);
    expect(button('3 秒後可重試').disabled).toBe(true);
    fireEvent.click(button('取消'));
    fireEvent.click(button('會員'));
    fireEvent.click(button('建立角色'));
    await advance(1000);
    expect(button('2 秒後可重試').disabled).toBe(true);
    fill('角色名稱', '雨音');
    fill('職業', '0');
    fill('等級', '157');
    fill('角色代碼', 'AB234567');
    await advance(2100);
    expect(button('建立角色').disabled).toBe(true);
    expect(list).toHaveBeenCalledOnce();
    fireEvent.click(button('重試'));
    await advance(100);
    expect(list).toHaveBeenCalledTimes(2);
    expect(button('建立角色').disabled).toBe(false);
    expect(create).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('建角限流從收到回應起算，重新開啟也不會提前送出', async () => {
  const { create } = await open();
  const response = pendingResponse();
  create.mockImplementationOnce(() => response.promise);
  vi.useFakeTimers();
  try {
    fireEvent.click(button('建立角色'));
    await advance(2000);
    response.resolve(limited());
    await advance(100);
    expect(button('3 秒後可重試').disabled).toBe(true);
    fireEvent.click(button('取消'));
    await advance(1000);
    fireEvent.click(button('會員'));
    fireEvent.click(button('建立角色'));
    expect(button('2 秒後可重試').disabled).toBe(true);
    await advance(2000);
    expect(button('建立角色').disabled).toBe(true);
    expect(create).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('會員選單讀取角色期間先列出目前角色，沒有其他角色時不留提示', async () => {
  const { list } = await setup(assigned);
  const response = pendingResponse();
  list.mockImplementationOnce(() => response.promise);
  fireEvent.click(trigger());
  expect(current()).toBeTruthy();
  expect(screen.getByText('正在載入角色…')).toBeTruthy();
  response.resolve(HttpResponse.json({ items: [role], next_cursor: null }));
  await waitFor(() => {
    expect(screen.queryByText('正在載入角色…')).toBeNull();
  });
  expect(current()).toBeTruthy();
  expect(screen.queryByText('切換')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('角色讀取限流期間重開選單不再送出查詢，倒數到期後可手動重試', async () => {
  const { list } = await setup(assigned);
  list.mockImplementationOnce(limited);
  vi.useFakeTimers();
  try {
    fireEvent.click(trigger());
    await advance(100);
    expect(button('3 秒後可重試').disabled).toBe(true);
    fireEvent.click(trigger());
    expect(current()).toBeNull();
    await advance(1000);
    fireEvent.click(trigger());
    await advance(100);
    expect(list).toHaveBeenCalledOnce();
    expect(button('2 秒後可重試').disabled).toBe(true);
    await advance(2000);
    expect(button('重試').disabled).toBe(false);
    expect(list).toHaveBeenCalledOnce();
    fireEvent.click(button('重試'));
    await advance(100);
    expect(screen.queryByRole('button', { name: /重試/ })).toBeNull();
    expect(current()).toBeTruthy();
    expect(list).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

it('首次建角後通知重疊讀到其他會員，立即收起清單且不再查詢其他角色', async () => {
  const { list, current } = await open();
  fireEvent.click(button('建立角色'));
  await screen.findByText('目前角色');
  expect(list).toHaveBeenCalledOnce();
  const changed = { ...assigned, account: { ...assigned.account, id: otherAccount.account.id } };
  current.mockImplementationOnce(() => {
    notifySessionChanged();
    return HttpResponse.json(changed);
  });
  vi.useFakeTimers();
  try {
    notifySessionChanged();
    await advance(150);
    await advance(20);
    expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
    expect(list).toHaveBeenCalledOnce();
    await advance(150);
    expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '完成' })).toBeNull();
    expect(list).toHaveBeenCalledOnce();
  } finally {
    await advance(150);
    vi.useRealTimers();
  }
});

it.each(['換人', '同一會員'])(
  '重疊通知先回原會員，等最後核對為%s才決定是否重新查詢清單',
  async (next) => {
    const { list, current } = await open();
    fireEvent.click(button('建立角色'));
    await screen.findByText('目前角色');
    expect(list).toHaveBeenCalledOnce();
    const changed = { ...assigned, account: { ...assigned.account, id: otherAccount.account.id } };
    current.mockImplementationOnce(() => {
      notifySessionChanged();
      return HttpResponse.json(assigned);
    });
    current.mockImplementationOnce(() => HttpResponse.json(next === '換人' ? changed : assigned));
    vi.useFakeTimers();
    try {
      notifySessionChanged();
      await advance(150);
      await advance(20);
      expect(list).toHaveBeenCalledOnce();
      expect(screen.queryByRole('dialog', { name: '角色清單' })).toBeNull();
      await advance(150);
      await advance(20);
      if (next === '換人') {
        expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
        expect(list).toHaveBeenCalledOnce();
      } else {
        expect(screen.getByText('目前角色')).toBeTruthy();
        expect(list).toHaveBeenCalledTimes(2);
        expect(button('完成').disabled).toBe(false);
      }
    } finally {
      await advance(150);
      vi.useRealTimers();
    }
  },
);

it('收到身分通知後，即使角色選單仍開著也不能重試查詢，核對後收合', async () => {
  const { list, current: read } = await setup(assigned);
  list.mockImplementationOnce(() => problem(403, 'ACCESS_MEMBER_REQUIRED'));
  fireEvent.click(trigger());
  await screen.findByRole('alert');
  const retry = button('重試');
  read.mockImplementationOnce(() =>
    HttpResponse.json({
      ...assigned,
      account: { ...assigned.account, id: otherAccount.account.id },
    }),
  );
  vi.useFakeTimers();
  try {
    notifySessionChanged();
    fireEvent.click(retry);
    await advance(50);
    expect(list).toHaveBeenCalledOnce();
    await advance(150);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(current()).toBeNull();
    expect(list).toHaveBeenCalledOnce();
  } finally {
    await advance(150);
    vi.useRealTimers();
  }
});

it('角色回應先於換人核對抵達，不能呈現或保留這批角色', async () => {
  const { client, list, current: read } = await setup(assigned);
  const gate = pendingResponse();
  list.mockImplementationOnce(() => gate.promise);
  fireEvent.click(trigger());
  await waitFor(() => {
    expect(list).toHaveBeenCalledOnce();
  });
  read.mockImplementationOnce(() =>
    HttpResponse.json({
      ...assigned,
      account: { ...assigned.account, id: otherAccount.account.id },
    }),
  );
  vi.useFakeTimers();
  try {
    notifySessionChanged();
    gate.resolve(
      HttpResponse.json({
        items: [{ ...role, id: otherCharacter.character.id, name: '另一位會員' }],
        next_cursor: null,
      }),
    );
    await advance(50);
    expect(screen.queryByText(/另一位會員/)).toBeNull();
    expect(client.getQueryData(['identity', 'characters', assigned.account.id])).toBeUndefined();
    await advance(150);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(list).toHaveBeenCalledOnce();
  } finally {
    gate.resolve(HttpResponse.error());
    await advance(150);
    vi.useRealTimers();
  }
});

it.each(['切回分頁', '恢復連線'])(
  '首次建角後%s，同一會員快速回應時清單仍能完成',
  async (trigger) => {
    const { list, current } = await open();
    fireEvent.click(button('建立角色'));
    await screen.findByText('目前角色');
    const reads = current.mock.calls.length;
    expect(button('完成').disabled).toBe(false);
    vi.useFakeTimers();
    try {
      await act(async () => {
        if (trigger === '切回分頁') {
          focusManager.setFocused(false);
          focusManager.setFocused(true);
        } else {
          onlineManager.setOnline(false);
          onlineManager.setOnline(true);
        }
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(current).toHaveBeenCalledTimes(reads + 1);
      expect(list).toHaveBeenCalledOnce();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText('目前角色')).toBeTruthy();
      expect(button('完成').disabled).toBe(false);
      fireEvent.click(button('完成'));
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      focusManager.setFocused(undefined);
      onlineManager.setOnline(true);
      vi.useRealTimers();
    }
  },
);

it('建角結果未定時清單先回來，等背景身分確認為原會員後即可手動重送', async () => {
  const { client, list, create, current } = await open();
  const roles = pendingResponse();
  const identity = pendingResponse();
  create.mockImplementationOnce(() => problem(409, 'REQUEST_IN_PROGRESS'));
  list.mockImplementationOnce(() => roles.promise);
  fireEvent.click(button('建立角色'));
  await waitFor(() => {
    expect(list).toHaveBeenCalledOnce();
  });
  const reading = vi.fn(() => identity.promise);
  server.use(http.get(base + '/me', reading, { once: true }));
  const background = client.invalidateQueries({ queryKey: ['identity', 'me'] });
  await waitFor(() => {
    expect(reading).toHaveBeenCalledOnce();
  });
  vi.useFakeTimers();
  try {
    roles.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    await advance(100);
    expect(client.getQueryState(['identity', 'characters', member.account.id])?.fetchStatus).toBe(
      'fetching',
    );
    expect(button('建立角色').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: '重試' })).toBeNull();
    identity.resolve(HttpResponse.json(member));
    await advance(100);
    await background;
    expect(button('建立角色').disabled).toBe(false);
    expect(screen.queryByRole('button', { name: '重試' })).toBeNull();
    expect(list).toHaveBeenCalledOnce();
    expect(reading).toHaveBeenCalledOnce();
    expect(current).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledOnce();
  } finally {
    identity.resolve(HttpResponse.json(member));
    vi.useRealTimers();
  }
  fireEvent.click(button('建立角色'));
  await screen.findByText('目前角色');
  expect(create).toHaveBeenCalledTimes(2);
  expect(create.mock.calls[0]?.[1]).toBeTruthy();
  expect(create.mock.calls[1]?.[1] === create.mock.calls[0]?.[1]).toBe(true);
});

it.each(['同一會員', '切換會員'])(
  '全站恢復連線時清單等待身分核對，若是%s則依核對結果顯示',
  async (next) => {
    const { list, current, client } = await setup(member, true);
    await fillFirst();
    fireEvent.click(button('建立角色'));
    await screen.findByText('目前角色');
    const reads = current.mock.calls.length;
    const order: string[] = [];
    current.mockImplementationOnce(() => {
      order.push('身分');
      return HttpResponse.json(
        next === '同一會員'
          ? assigned
          : {
              ...assigned,
              account: { ...assigned.account, id: otherAccount.account.id },
            },
      );
    });
    list.mockImplementationOnce(() => {
      order.push('清單');
      return HttpResponse.json({ items: [{ ...role, name: '天青' }], next_cursor: null });
    });
    const listError = vi.fn();
    const cache = client.getQueryCache();
    const filter = { queryKey: ['identity', 'characters', assigned.account.id], exact: true };
    const unsubscribe = cache.subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'error' &&
        event.query === cache.find(filter)
      )
        listError();
    });
    vi.useFakeTimers();
    try {
      await act(async () => {
        onlineManager.setOnline(false);
        window.dispatchEvent(new Event('online'));
        await vi.advanceTimersByTimeAsync(150);
      });
      await advance(50);
      expect(listError).not.toHaveBeenCalled();
      expect(onlineManager.isOnline()).toBe(true);
      expect(current).toHaveBeenCalledTimes(reads + 1);
      if (next === '同一會員') {
        expect(order).toEqual(['身分', '清單']);
        expect(list).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(within(screen.getByRole('dialog')).getByText(/天青/)).toBeTruthy();
        expect(button('完成').disabled).toBe(false);
      } else {
        expect(order).toEqual(['身分']);
        expect(list).toHaveBeenCalledOnce();
        expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
      }
    } finally {
      unsubscribe();
      onlineManager.setOnline(true);
      vi.useRealTimers();
    }
  },
);

it('角色清單在身分變更後不保留原會員的資料', async () => {
  const { client } = await setup(assigned);
  fireEvent.click(trigger());
  await waitFor(() => {
    expect(client.getQueryData(['identity', 'characters', assigned.account.id])).toEqual([role]);
  });
  server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
  notifySessionChanged();
  await screen.findByRole('button', { name: /雨音/ });
  expect(client.getQueryData(['identity', 'characters', assigned.account.id])).toBeUndefined();
});

it.each(['過期', '其他會員', '同編號訪客', '同一會員'])(
  '未收到廣播而重讀身分時只保留目前會員清單，結果為 %s',
  async (change) => {
    const { client } = await setup(assigned);
    fireEvent.click(trigger());
    const key = ['identity', 'characters', assigned.account.id];
    await waitFor(() => {
      expect(client.getQueryData(key)).toEqual([role]);
    });
    const changed = { ...member, account: { ...member.account, id: otherAccount.account.id } };
    const current = change === '同一會員' ? assigned : change === '其他會員' ? changed : guest;
    server.use(
      http.get(base + '/me', () =>
        change === '過期' ? problem(401, 'ACCESS_SESSION_REQUIRED') : HttpResponse.json(current),
      ),
    );
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    if (change === '同一會員') expect(client.getQueryData(key)).toEqual([role]);
    else expect(client.getQueryData(key)).toBeUndefined();
  },
);
