import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { advance, button } from '../../../mocks/app';
import { FakeSocket } from '../../../mocks/fake-socket';
import { createQueryClient } from '../../../shared/api';
import { useRealtimeConnection } from '../../../shared/realtime';
import { IdentityProvider, useMe } from '../../identity';
import {
  base,
  guest,
  limited,
  member,
  otherAccount,
  pendingResponse,
  problem,
} from '../../identity/fixtures';
import type { GuildDetail, JoinMode } from '../api';
import { GuildHome } from './guild-home';
import { GuildJoin } from './guild-join';

const guild: GuildDetail = {
  id: '01a23ecd-d6b0-7a12-8256-249658296048',
  name: '楓之港',
  join_mode: 'OPEN',
  description_html: null,
  icon_version: null,
  member_count: 15,
  capacity: null,
  min_level: 0,
  my_role: null,
  officers: [],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  created_by: null,
};
const account = { ...member, character: guest.character };
const password = () => screen.getByLabelText<HTMLInputElement>('公會密碼');
const fill = (value: string) => fireEvent.change(password(), { target: { value } });
const reply = (status: components['schemas']['GuildJoinStatus']) =>
  HttpResponse.json({ status }, { status: 201 });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function open(mode: JoinMode, initial: typeof member | null = account) {
  const client = createQueryClient();
  let me = initial;
  const post = vi.fn<(body: unknown, key: string | null) => Response | Promise<Response>>(() =>
    reply('JOINED'),
  );
  server.use(
    http.get(base + '/me', () =>
      me ? HttpResponse.json(me) : problem(401, 'ACCESS_SESSION_REQUIRED'),
    ),
    http.post(base + '/guilds/' + guild.id + '/join-requests', async ({ request }) =>
      post(await request.json(), request.headers.get('Idempotency-Key')),
    ),
  );
  function Page({
    detail,
    disabled,
    suspended,
  }: {
    detail: GuildDetail;
    disabled: boolean;
    suspended: boolean;
  }) {
    useRealtimeConnection();
    const user = useMe();
    if (!user.isSuccess) return null;
    const id = user.data?.account.kind === 'MEMBER' ? user.data.account.id : null;
    return (
      <GuildJoin
        guild={detail}
        accountId={id}
        disabled={disabled || user.isFetching}
        suspended={suspended}
      />
    );
  }
  function frame(detail: GuildDetail, disabled = false, suspended = false) {
    return (
      <QueryClientProvider client={client}>
        <IdentityProvider>
          <Page detail={detail} disabled={disabled} suspended={suspended} />
        </IdentityProvider>
      </QueryClientProvider>
    );
  }
  const view = render(frame({ ...guild, join_mode: mode }));
  return {
    post,
    client,
    changeAccount: (next: typeof member | null) => {
      me = next;
    },
    refresh: (change: Partial<GuildDetail>, disabled = false) => {
      view.rerender(frame({ ...guild, join_mode: mode, ...change }, disabled));
    },
    suspend: () => {
      view.rerender(frame({ ...guild, join_mode: mode }, true, true));
    },
  };
}

function openHome(mode: JoinMode) {
  const client = createQueryClient();
  const current: GuildDetail = { ...guild, join_mode: mode };
  const path = base + '/guilds/' + current.id;
  const post = vi.fn<(body: unknown, key: string | null) => Response | Promise<Response>>(() => {
    current.my_role = 'MEMBER';
    return reply('JOINED');
  });
  server.use(
    http.get(base + '/me', () => HttpResponse.json(account)),
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({
        items: current.my_role
          ? [{ ...current, my_role: current.my_role, joined_at: current.updated_at }]
          : [],
        next_cursor: null,
      } satisfies components['schemas']['PageGuildMyGuildItem']),
    ),
    http.get(path, () => HttpResponse.json(current)),
    http.post(path + '/join-requests', async ({ request }) =>
      post(await request.json(), request.headers.get('Idempotency-Key')),
    ),
  );
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <GuildHome
          guildId={current.id}
          onGone={vi.fn()}
          page="home"
          onReturn={vi.fn()}
          links={{
            intro: '介紹',
            members: <span>公會成員</span>,
            announcements: '公告',
            parties: '隊伍',
            calendar: '行事曆',
            settings: '設定',
          }}
        />
      </IdentityProvider>
    </QueryClientProvider>,
  );
  return { client, post, current };
}

async function click(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

it.each([
  { initial: null, title: '快速登入' },
  { initial: guest, title: '成為會員' },
])('入會前先確認身分，顯示「$title」且不送出', async ({ initial, title }) => {
  const { post } = open('PASSWORD', initial);
  await click('輸入密碼');
  await screen.findByRole('dialog', { name: title });
  expect(screen.queryByLabelText('公會密碼')).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it('登入後由會員再次按下直接加入才送出，連按不重送', async () => {
  const { post, changeAccount } = open('OPEN', null);
  server.use(
    http.post(base + '/auth/quick-login', () => {
      changeAccount(account);
      return HttpResponse.json(
        { account: account.account, character: account.character, guest_ended: null },
        { headers: { 'X-Oneshort-Session': 'changed' } },
      );
    }),
  );
  await click('直接加入');
  await screen.findByRole('dialog', { name: '快速登入' });
  fireEvent.change(screen.getByLabelText('登入帳號'), { target: { value: 'Maple123' } });
  fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '1234' } });
  await click('登入');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('直接加入').disabled).toBe(false);
  });
  expect(post).not.toHaveBeenCalled();
  const pending = pendingResponse();
  post.mockImplementationOnce(() => pending.promise);
  fireEvent.click(button('直接加入'));
  const sending = button('處理中…');
  expect(sending.disabled).toBe(true);
  fireEvent.click(sending);
  await waitFor(() => {
    expect(post).toHaveBeenCalledExactlyOnceWith({}, expect.any(String));
  });
  pending.resolve(reply('JOINED'));
  await waitFor(() => {
    expect(screen.queryByText('處理中…')).toBeNull();
  });
  expect(screen.queryByText('待審核')).toBeNull();
  expect(post).toHaveBeenCalledOnce();
});

it.each([
  ['直接加入', 'OPEN'],
  ['申請加入', 'APPROVAL'],
] as const)(
  '按下「%s」後才發現公會需要密碼，重讀設定並提示，手動輸入密碼才再送出',
  async (label, mode) => {
    const { post, current } = openHome(mode);
    await screen.findByRole('button', { name: label });
    current.join_mode = 'PASSWORD';
    post.mockImplementationOnce(() => problem(400, 'GUILD_PASSWORD_REQUIRED'));
    await click(label);
    await screen.findByRole('button', { name: '輸入密碼' });
    expect(screen.getByRole('alert').textContent).toBe('入會方式已變更，請確認後再試。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).toHaveBeenCalledExactlyOnceWith({}, expect.any(String));
    await click('輸入密碼');
    expect(screen.queryByRole('alert')).toBeNull();
    fill('楓葉');
    await click('加入公會');
    await screen.findByText('公會成員');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith({ password: '楓葉' }, expect.any(String));
    expect(post.mock.calls[0]?.[1]).not.toBe(post.mock.calls[1]?.[1]);
  },
);

it.each(['先收到回應', '先重讀設定'])(
  '密碼入會回 409 設定已變更，%s後仍保留提示，依新方式重新加入',
  async (order) => {
    const { post, current, client } = openHome('PASSWORD');
    const delayed = pendingResponse();
    post.mockImplementationOnce(() => delayed.promise);
    await click('輸入密碼');
    fill('舊密碼');
    await click('加入公會');
    await waitFor(() => {
      expect(post).toHaveBeenCalledExactlyOnceWith({ password: '舊密碼' }, expect.any(String));
    });
    current.join_mode = 'OPEN';
    if (order === '先重讀設定') {
      await act(() => client.invalidateQueries({ queryKey: ['guild', 'detail'] }));
      await screen.findByText('開放');
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    delayed.resolve(problem(409, 'GUILD_JOIN_SETTINGS_CHANGED'));
    await screen.findByRole('button', { name: '直接加入' });
    expect(screen.getByRole('alert').textContent).toBe('入會方式已變更，請確認後再試。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).toHaveBeenCalledOnce();
    await click('直接加入');
    await screen.findByText('公會成員');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith({}, expect.any(String));
    expect(post.mock.calls[0]?.[1]).not.toBe(post.mock.calls[1]?.[1]);
  },
);

it('密碼入會設定變動後仍需密碼，再送時顯示這次的欄位錯誤', async () => {
  const { post } = openHome('PASSWORD');
  post.mockImplementationOnce(() => problem(409, 'GUILD_JOIN_SETTINGS_CHANGED'));
  post.mockImplementationOnce(() => problem(403, 'GUILD_PASSWORD_INCORRECT'));
  await click('輸入密碼');
  fill('舊密碼');
  await click('加入公會');
  await screen.findByText('入會方式已變更，請確認後再試。');
  fill('另一組密碼');
  await click('加入公會');
  await screen.findByText('公會密碼錯誤，請重新輸入。');
  expect(screen.queryByText('入會方式已變更，請確認後再試。')).toBeNull();
  expect(post).toHaveBeenCalledTimes(2);
});

it('非成員詳情先回覆，入會核對身分途中背景重讀已確認的空清單不會中斷直接加入', async () => {
  const initial = pendingResponse();
  const { client, post } = openHome('OPEN');
  server.use(http.get(base + '/me/guilds', () => initial.promise, { once: true }));
  await waitFor(() => {
    expect(client.getQueryData(['guild', 'detail', guild.id, account.account.id])).toMatchObject({
      my_role: null,
    });
  });
  initial.resolve(HttpResponse.json({ items: [], next_cursor: null }));
  await screen.findByRole('button', { name: '直接加入' });
  const check = pendingResponse();
  const request = vi.fn(() => check.promise);
  server.use(http.get(base + '/me', request, { once: true }));
  await click('直接加入');
  await waitFor(() => {
    expect(request).toHaveBeenCalledOnce();
  });
  act(() => {
    void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
  });
  expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(1);
  expect(post).not.toHaveBeenCalled();
  check.resolve(HttpResponse.json(account));
  await waitFor(() => {
    expect(post).toHaveBeenCalledOnce();
  });
  await screen.findByText('公會成員');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('直接加入回 409 已是成員，先提示，重讀會籍後才開放成員入口', async () => {
  const { post, current } = openHome('OPEN');
  await screen.findByRole('button', { name: '直接加入' });
  const detail = pendingResponse();
  server.use(http.get(base + '/guilds/' + guild.id, () => detail.promise, { once: true }));
  post.mockImplementationOnce(() => problem(409, 'GUILD_ALREADY_MEMBER'));
  await click('直接加入');
  await screen.findByText('你已是這個公會的成員。');
  expect(screen.queryByText('公會成員')).toBeNull();
  expect(button('直接加入').disabled).toBe(true);
  current.my_role = 'MEMBER';
  detail.resolve(HttpResponse.json(current));
  await screen.findByText('公會成員');
  expect(screen.queryByRole('button', { name: '直接加入' })).toBeNull();
  expect(post).toHaveBeenCalledOnce();
});

it('加入回 409 公會已額滿，重讀人數後保留提示，手動再試換新鍵', async () => {
  const { post, current } = openHome('OPEN');
  await screen.findByRole('button', { name: '直接加入' });
  current.member_count = 16;
  post.mockImplementationOnce(() => problem(409, 'GUILD_FULL'));
  await click('直接加入');
  await screen.findByText('16 位');
  expect(screen.getByRole('alert').textContent).toBe('公會已額滿。');
  expect(screen.queryByText('公會成員')).toBeNull();
  expect(post).toHaveBeenCalledOnce();
  await click('直接加入');
  await screen.findByText('公會成員');
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0]?.[1]).not.toBe(post.mock.calls[1]?.[1]);
});

it('密碼必填、最多 20 字且原樣傳送，密碼錯誤標示欄位，修改後換鍵', async () => {
  const { post } = open('PASSWORD');
  post.mockImplementationOnce(() => problem(403, 'GUILD_PASSWORD_INCORRECT'));
  await click('輸入密碼');
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  expect(password().type).toBe('password');
  expect(password().autocomplete).toBe('off');
  expect(button('加入公會').disabled).toBe(true);
  fill('a'.repeat(21));
  await screen.findByText('公會密碼最多 20 字。');
  expect(button('加入公會').disabled).toBe(true);
  fill('錯的密碼');
  await click('加入公會');
  await screen.findByText('公會密碼錯誤，請重新輸入。');
  expect(password().getAttribute('aria-invalid')).toBe('true');
  expect(button('加入公會').disabled).toBe(true);
  const valid = ' ' + '🍁'.repeat(10) + '春'.repeat(8) + ' ';
  fill(valid);
  await click('加入公會');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post).toHaveBeenLastCalledWith({ password: valid }, expect.any(String));
  expect(post.mock.calls[0]?.[1]).not.toBe(post.mock.calls[1]?.[1]);
});

it.each([
  [401, 'ACCESS_SESSION_REQUIRED', null],
  [403, 'ACCESS_MEMBER_REQUIRED', guest],
] as const)('入會回 %i %s 時關閉密碼視窗，交由身分流程重新確認', async (status, code, current) => {
  const { post, changeAccount } = open('PASSWORD');
  post.mockImplementationOnce(() => {
    changeAccount(current);
    return problem(status, code);
  });
  await click('輸入密碼');
  fill('過期前的密碼');
  await click('加入公會');
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(screen.queryByLabelText('公會密碼')).toBeNull();
  expect(post).toHaveBeenCalledOnce();
});

it('密碼欄位的後端驗證錯誤沒有說明時，仍以錯誤碼提示並停用按鈕', async () => {
  const { post } = open('PASSWORD');
  post.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED', 'password'));
  await click('輸入密碼');
  fill('🍁'.repeat(20));
  await click('加入公會');
  await screen.findByText('輸入的資料格式不正確');
  expect(password().getAttribute('aria-invalid')).toBe('true');
  expect(button('加入公會').disabled).toBe(true);
});

it('取消密碼輸入時清空草稿、歸還焦點，換人核對失敗時也不送出', async () => {
  const { post, changeAccount } = open('PASSWORD');
  await click('輸入密碼');
  fill('秘密');
  fireEvent(screen.getByRole('dialog'), new Event('cancel'));
  expect(document.activeElement).toBe(button('輸入密碼'));
  await click('輸入密碼');
  expect(password().value).toBe('');
  fill('甲的密碼');
  changeAccount({ ...account, account: { ...account.account, id: otherAccount.account.id } });
  await click('加入公會');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(post).not.toHaveBeenCalled();
  await click('輸入密碼');
  expect(password().value).toBe('');
});

it.each([
  ['斷線', () => HttpResponse.error()],
  ['成功回應缺少狀態', () => HttpResponse.json({}, { status: 201 })],
  ['伺服器失敗', () => problem(503, 'SYSTEM_INTERNAL_ERROR')],
  ['處理中', () => problem(409, 'REQUEST_IN_PROGRESS')],
] as const)('密碼入會遇到%s，手動核對沿用原內容與鍵，快取不留密碼', async (_, first) => {
  const { post, client } = open('PASSWORD');
  post.mockImplementationOnce(first);
  await click('輸入密碼');
  fill('不儲存這組密碼');
  await click('加入公會');
  await screen.findByRole('button', { name: '核對結果' });
  expect(password().matches(':disabled')).toBe(true);
  expect(post).toHaveBeenCalledExactlyOnceWith({ password: '不儲存這組密碼' }, expect.any(String));
  const checking = pendingResponse();
  post.mockImplementationOnce(() => checking.promise);
  await click('核對結果');
  await waitFor(() => {
    expect(post).toHaveBeenCalledTimes(2);
  });
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  expect(
    JSON.stringify(
      client
        .getMutationCache()
        .getAll()
        .map(({ state }) => state.variables),
    ),
  ).not.toContain('不儲存這組密碼');
  checking.resolve(reply('JOINED'));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it('暫時無法核對會員時隱藏密碼與操作，同會員恢復後保留草稿與原鍵', async () => {
  const { post, suspend, refresh } = open('PASSWORD');
  post.mockImplementationOnce(() => HttpResponse.error());
  await click('輸入密碼');
  fill('留在原分頁');
  await click('加入公會');
  await screen.findByRole('button', { name: '核對結果' });
  suspend();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByDisplayValue('留在原分頁')).toBeNull();
  refresh({});
  expect(password().value).toBe('留在原分頁');
  expect(password().disabled).toBe(true);
  expect(post).toHaveBeenCalledExactlyOnceWith({ password: '留在原分頁' }, expect.any(String));
  await click('核對結果');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
});

it('暫時隱藏後若改為開放，清空密碼草稿，再改回密碼也不恢復', async () => {
  const { post, suspend, refresh } = open('PASSWORD');
  await click('輸入密碼');
  fill('只給本次使用');
  suspend();
  expect(screen.queryByRole('dialog')).toBeNull();
  refresh({ join_mode: 'OPEN' });
  expect(button('直接加入').disabled).toBe(false);
  refresh({});
  await click('輸入密碼');
  expect(password().value).toBe('');
  expect(post).not.toHaveBeenCalled();
});

it('第一次沒收到結果，第二次核對被其他分頁擋下，第三次仍沿用第一把鍵', async () => {
  const { post } = open('PASSWORD');
  post.mockImplementationOnce(() => HttpResponse.error());
  await click('輸入密碼');
  fill('密碼');
  await click('加入公會');
  await screen.findByRole('button', { name: '核對結果' });
  vi.spyOn(navigator.locks, 'request').mockImplementationOnce((_name, _options, run) =>
    Promise.resolve(run(null)),
  );
  await click('核對結果');
  await screen.findByText('其他分頁正在處理操作，請稍後再試。');
  expect(post).toHaveBeenCalledOnce();
  expect(password().matches(':disabled')).toBe(true);
  await click('核對結果');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
});

it('密碼加入收到 503 與 Retry-After 時，倒數結束才能用原密碼和原鍵核對', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const { post } = open('PASSWORD');
  post.mockImplementationOnce(() => {
    const response = problem(503, 'SYSTEM_SESSION_VERIFYING');
    response.headers.set('Retry-After', '30');
    return response;
  });
  await click('輸入密碼');
  fill(' 原密碼 ');
  await click('加入公會');
  await screen.findByRole('button', { name: /秒後可重試/ });
  await advance(25000);
  expect(password().disabled).toBe(true);
  const countdown = button(/秒後可重試/);
  expect(countdown.disabled).toBe(true);
  fireEvent.click(countdown);
  await advance(6000);
  expect(post).toHaveBeenCalledExactlyOnceWith({ password: ' 原密碼 ' }, expect.any(String));
  await click('核對結果');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
});

it('入會限流倒數結束才允許重試，離線和重讀中禁止寫入，手動重送沿用同一把鍵', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const { post, refresh } = open('OPEN');
  post.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
  await click('直接加入');
  const retry = await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ });
  expect(retry.disabled).toBe(true);
  await advance(31000);
  refresh({}, true);
  expect(button('直接加入').disabled).toBe(true);
  refresh({});
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fireEvent(window, new Event('offline'));
  expect(button('直接加入').disabled).toBe(true);
  online.mockReturnValue(true);
  fireEvent(window, new Event('online'));
  expect(post).toHaveBeenCalledOnce();
  await click('直接加入');
  await waitFor(() => {
    expect(post).toHaveBeenCalledTimes(2);
  });
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
});

it('待審期間只接受本人及同公會的審核通知，婉拒後可再次申請', async () => {
  const { post } = open('APPROVAL');
  post.mockImplementation(() => reply('PENDING'));
  await click('申請加入');
  await screen.findByText('待審核');
  expect(screen.queryByRole('button', { name: '申請加入' })).toBeNull();
  expect(post).toHaveBeenCalledExactlyOnceWith({}, expect.any(String));
  const socket = FakeSocket.last;
  const room = 'account:' + account.account.id;
  const event = { guild_id: guild.id, request_id: 'r1', status: 'REJECTED', reason: null };
  act(() => {
    socket.accept();
    socket.emit('guild.join_request.reviewed', event, 'account:other');
    socket.emit('guild.join_request.reviewed', { ...event, guild_id: 'other' }, room);
  });
  expect(screen.getByText('待審核')).toBeTruthy();
  act(() => {
    socket.emit('guild.join_request.reviewed', event, room);
  });
  await click('申請加入');
  await screen.findByText('待審核');
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0]?.[1]).not.toBe(post.mock.calls[1]?.[1]);
  act(() => {
    socket.emit('guild.join_request.reviewed', event, room);
  });
  expect(screen.getByText('待審核')).toBeTruthy();
});

it.each(['OPEN', 'PASSWORD'] as const)(
  '待審期間改成 %s 時，可依新方式加入，重讀會籍後才顯示成員入口',
  async (mode) => {
    const { client, current, post } = openHome('APPROVAL');
    post.mockImplementationOnce(() => reply('PENDING'));
    await click('申請加入');
    await screen.findByText('待審核');
    expect(screen.queryByText('公會成員')).toBeNull();
    expect(post).toHaveBeenCalledExactlyOnceWith({}, expect.any(String));
    current.join_mode = mode;
    await act(() => client.invalidateQueries({ queryKey: ['guild', 'detail'] }));
    if (mode === 'PASSWORD') {
      await click('輸入密碼');
      fill(' 新密碼 ');
      await click('加入公會');
    } else await click('直接加入');
    await screen.findByText('公會成員');
    expect(screen.queryByText('待審核')).toBeNull();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith(
      mode === 'PASSWORD' ? { password: ' 新密碼 ' } : {},
      expect.any(String),
    );
    expect(post.mock.calls[0]?.[1]).not.toBe(post.mock.calls[1]?.[1]);
  },
);

it('切換到其他會員，不顯示前一個會員的待審狀態', async () => {
  const { post, changeAccount, client } = open('APPROVAL');
  post.mockImplementationOnce(() => reply('PENDING'));
  await click('申請加入');
  await screen.findByText('待審核');
  changeAccount({ ...account, account: { ...account.account, id: otherAccount.account.id } });
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
  await screen.findByRole('button', { name: '申請加入' });
  expect(screen.queryByText('待審核')).toBeNull();
  expect(post).toHaveBeenCalledOnce();
});

it('申請送出後先收到審核通知，遲到的待審回應不能再鎖住入會按鈕', async () => {
  const { post } = open('APPROVAL');
  const pending = pendingResponse();
  post.mockImplementationOnce(() => pending.promise);
  await click('申請加入');
  await waitFor(() => {
    expect(post).toHaveBeenCalledOnce();
  });
  act(() => {
    FakeSocket.last.accept();
    FakeSocket.last.emit(
      'guild.join_request.reviewed',
      { guild_id: guild.id, request_id: 'r1', status: 'REJECTED', reason: null },
      'account:' + account.account.id,
    );
  });
  pending.resolve(reply('PENDING'));
  await screen.findByRole('button', { name: '申請加入' });
  expect(screen.queryByText('待審核')).toBeNull();
});

it('送出前核對身分期間，加入方式已經改變，關閉對話框且不送出舊密碼', async () => {
  const { post, refresh, client } = open('PASSWORD');
  await click('輸入密碼');
  fill('只給原來公會');
  const check = pendingResponse();
  const request = vi.fn(() => check.promise);
  server.use(http.get(base + '/me', request, { once: true }));
  await click('加入公會');
  await waitFor(() => {
    expect(request).toHaveBeenCalledOnce();
  });
  refresh({ join_mode: 'OPEN' });
  expect(screen.queryByRole('dialog')).toBeNull();
  check.resolve(HttpResponse.json(account));
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(button('直接加入').disabled).toBe(false);
  });
  expect(post).not.toHaveBeenCalled();
  refresh({ join_mode: 'PASSWORD' });
  await click('輸入密碼');
  expect(password().value).toBe('');
});

it('密碼加入也依後端結果顯示待審，公會改為開放或密碼可再加入，切換公會後不沿用待審狀態', async () => {
  const { post, refresh } = open('PASSWORD');
  post.mockImplementationOnce(() => reply('PENDING'));
  await click('輸入密碼');
  fill('原密碼');
  await click('加入公會');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(screen.getByText('待審核')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '輸入密碼' })).toBeNull();
  refresh({ join_mode: 'APPROVAL' });
  await screen.findByText('待審核');
  refresh({ join_mode: 'OPEN' });
  expect(button('直接加入').disabled).toBe(false);
  refresh({ join_mode: 'PASSWORD' });
  expect(button('輸入密碼').disabled).toBe(false);
  refresh({ join_mode: 'APPROVAL' });
  expect(screen.getByText('待審核')).toBeTruthy();
  refresh({ id: 'other', join_mode: 'APPROVAL' });
  expect(button('申請加入').disabled).toBe(false);
});
