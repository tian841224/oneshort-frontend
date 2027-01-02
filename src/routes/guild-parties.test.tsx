import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../contract/openapi.gen';
import {
  base,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { party, raidTargets, room, seated, serveParty, slot } from '../features/party/fixtures';
import { advance, button, dialog, openApp } from '../mocks/app';
import { reconnect } from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import { server } from '../mocks/server';
import { notifySessionChanged } from '../shared/api';

type Schemas = components['schemas'];
type Reply = Response | Promise<Response>;

const guild = {
  id: '01a23ecd-d6b0-7a12-8256-2496582960b1',
  name: '楓之旅人',
  join_mode: 'OPEN',
  min_level: 0,
  capacity: null,
  description_html: '一起練等',
  member_count: 3,
  icon_version: null,
  created_at: '2026-07-01T08:00:00Z',
  updated_at: '2026-07-01T08:00:00Z',
} satisfies Schemas['GuildSummaryResponse'];
const other = '01a23ecd-4444-7000-8000-000000000001';
const home = '/guilds/' + guild.id;
const path = home + '?view=parties';
const scope = { scope: 'GUILD', guild_id: guild.id } as const;
const team = room(2, '本會炎魔團', scope);
const detail = party(2, { ...scope, title: team.title }, [slot(2), slot(3)]);
const empty = { items: [], next_cursor: null };

function serve({
  joined = true,
  role = 'MEMBER',
}: { joined?: boolean; role?: 'MEMBER' | 'OFFICER' } = {}) {
  const { state: identity } = serveMember();
  const state = { joined, role, joinedAt: '2026-07-01T08:00:00Z' };
  const list = vi.fn<(query: URLSearchParams) => Reply>(() =>
    HttpResponse.json({ items: [team], next_cursor: null }),
  );
  const create = vi.fn<(body: Schemas['PartyCreatePartyRequest'], key: string | null) => Reply>(
    () => HttpResponse.json(detail, { status: 201 }),
  );
  server.use(
    http.get(base + home, () =>
      HttpResponse.json({
        ...guild,
        my_role: state.joined ? state.role : null,
        officers: [],
        created_by: null,
      } satisfies Schemas['GuildDetailResponse']),
    ),
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({
        items: state.joined ? [{ ...guild, my_role: state.role, joined_at: state.joinedAt }] : [],
        next_cursor: null,
      } satisfies Schemas['PageGuildMyGuildItem']),
    ),
    http.get(base + home + '/announcements', () => HttpResponse.json(empty)),
    http.get(base + '/catalog/raid-targets', () =>
      HttpResponse.json({ items: raidTargets, next_cursor: null }),
    ),
    http.get(base + '/parties', ({ request }) => {
      const query = new URL(request.url).searchParams;
      return query.has('guild_id') ? list(query) : HttpResponse.json(empty);
    }),
    http.post(base + '/parties', async ({ request }) =>
      create((await request.json()) as never, request.headers.get('Idempotency-Key')),
    ),
  );
  return { identity, state, list, create };
}

function emit(...[type, data, target = 'guild:' + guild.id]: [string, object, string?]) {
  act(() => {
    FakeSocket.last.accept();
    FakeSocket.last.emit(type, data, target);
  });
}
/** 後端對目前連線上每個已送出的訂閱的回覆。沒有 code 時代表成功。 */
function answer(name: string, code?: string) {
  act(() => {
    for (const { op, room: subscribed, ref } of [...FakeSocket.last.sent])
      if (op === 'subscribe' && subscribed === name)
        FakeSocket.last.receive(
          code ? { op: 'error', ref, code, message: '' } : { op: 'ack', ref, room: name },
        );
  });
}
/** 切到其他應用程式再回來。 */
function refocus() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}
function revoke(id = guild.id) {
  emit('subscription.revoked', { room: 'guild:' + id }, 'account:1');
}

const card = (title = team.title) =>
  screen.findByRole<HTMLButtonElement>('button', { name: new RegExp(title) });

/** 填好建隊視窗，回傳送出按鈕。 */
async function fill(password?: string) {
  const create = await screen.findByRole<HTMLButtonElement>('button', { name: '建立隊伍' });
  await waitFor(() => {
    expect(create.disabled).toBe(false);
  });
  fireEvent.click(create);
  await screen.findByRole('dialog', { name: '建立公會隊伍' });
  const basics = dialog('建立公會隊伍');
  await basics.findByRole('option', { name: '殘暴炎魔' });
  fireEvent.change(basics.getByLabelText('房間名稱'), { target: { value: team.title } });
  fireEvent.change(basics.getByLabelText('挑戰目標'), { target: { value: raidTargets[0]?.id } });
  if (password) {
    fireEvent.click(basics.getByText('密碼'));
    fireEvent.change(basics.getByLabelText('房間密碼'), { target: { value: password } });
  }
  fireEvent.click(basics.getByRole('button', { name: '下一步' }));
  await screen.findByRole('dialog', { name: '設定空位' });
  return dialog('設定空位').getByRole<HTMLButtonElement>('button', { name: '建立房間' });
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
});
afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('公會隊伍清單', () => {
  it('成員從分頁開啟，只讀本會的隊伍，按卡片直接進入房間，不必看房', async () => {
    const { list } = serve();
    const { visit } = serveParty(detail);
    const { router } = await openApp(home);
    const nav = within(await screen.findByRole('navigation', { name: '公會功能' }));
    fireEvent.click(nav.getByRole('link', { name: '公會隊伍' }));
    fireEvent.click(await card());
    await screen.findByRole('heading', { name: team.title });
    expect(Object.fromEntries(list.mock.calls[0]?.[0] ?? [])).toEqual({
      guild_id: guild.id,
      limit: '100',
    });
    expect(router.state.location.pathname).toBe('/parties/' + team.id);
    expect(visit).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '進入房間' })).toBeNull();
  });

  it('非成員直接開啟時回到公會介紹，不讀取隊伍也不能建立', async () => {
    const { list } = serve({ joined: false });
    const { router } = await openApp(path);
    await screen.findByText('一起練等');
    await waitFor(() => {
      expect(router.state.location.search).not.toHaveProperty('view');
    });
    expect(screen.queryByRole('link', { name: '公會隊伍' })).toBeNull();
    expect(screen.queryByRole('button', { name: '建立隊伍' })).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  it('讀取失敗時說明原因，成功讀到空清單才說明沒有隊伍', async () => {
    const { list } = serve();
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    list.mockImplementation(() => HttpResponse.json(empty));
    await openApp(path);
    const retry = await screen.findByRole('button', { name: '重試' });
    expect(screen.queryByText('目前沒有公會隊伍。')).toBeNull();
    fireEvent.click(retry);
    await screen.findByText('目前沒有公會隊伍。');
  });

  it('下一頁失敗時保留已讀到的隊伍，重試只讀下一頁', async () => {
    const { list } = serve();
    const second = room(4, '本會第二團', scope);
    list.mockImplementationOnce(() => HttpResponse.json({ items: [team], next_cursor: 'next' }));
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    list.mockImplementation(() => HttpResponse.json({ items: [second], next_cursor: null }));
    await openApp(path);
    const retry = await screen.findByRole('button', { name: '重試' });
    await card();
    fireEvent.click(retry);
    await card(second.title);
    expect(list.mock.calls.map(([query]) => query.get('cursor'))).toEqual([null, 'next', 'next']);
  });

  it('下一頁要求等待時收起整份清單，到期後從第一頁重讀', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { list } = serve();
    list.mockImplementationOnce(() => HttpResponse.json({ items: [team], next_cursor: 'next' }));
    list.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 5));
    await openApp(path);
    await screen.findByRole('button', { name: /秒後可重試/ });
    expect(screen.queryByText(team.title)).toBeNull();
    await advance(6000);
    fireEvent.click(await screen.findByRole('button', { name: '重試' }));
    await card();
    expect(list.mock.calls.map(([query]) => query.get('cursor'))).toEqual([null, 'next', null]);
  });

  it('重新核對會籍期間不讀取，確認後才重讀', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { list, state } = serve();
    await openApp(path);
    await card();
    act(() => {
      FakeSocket.last.accept();
    });
    await advance(5000);
    const before = list.mock.calls.length;
    const gate = pendingResponse();
    server.use(http.get(base + '/me/guilds', () => gate.promise));
    await reconnect();
    await advance(10_000);
    expect(screen.queryByRole('button', { name: new RegExp(team.title) })).toBeNull();
    expect(list).toHaveBeenCalledTimes(before);
    gate.resolve(
      HttpResponse.json({
        items: [{ ...guild, my_role: state.role, joined_at: state.joinedAt }],
        next_cursor: null,
      }),
    );
    await card();
    expect(list.mock.calls.length).toBeGreaterThan(before);
  });

  it('要求等待時倒數，離開再回來仍要等到期限', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { list } = serve();
    list.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 600));
    const { router } = await openApp(path);
    await screen.findByRole('button', { name: /秒後可重試/ });
    await act(() => router.navigate({ to: '/' }));
    await advance(360_000);
    await act(() => router.navigate({ to: path as never }));
    const retry = await screen.findByRole<HTMLButtonElement>('button', {
      name: /^(240|239|238) 秒後可重試$/,
    });
    expect(retry.disabled).toBe(true);
    expect(list).toHaveBeenCalledOnce();
  });

  it('本會的隊伍有變動才重讀，不受公開房間影響', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { list } = serve();
    await openApp(path);
    await card();
    await advance(5000);
    const before = list.mock.calls.length;
    emit('parties.changed', { party_id: team.id, revision: 3 }, 'parties:public');
    await advance(5000);
    expect(list).toHaveBeenCalledTimes(before);
    list.mockImplementation(() =>
      HttpResponse.json({ items: [room(5, '剛建立的隊伍', scope)], next_cursor: null }),
    );
    emit('parties.changed', { party_id: team.id, revision: 3 });
    await advance(5000);
    await card('剛建立的隊伍');
  });

  it('換成同公會的另一個帳號時，不顯示原帳號的清單，改讀自己的', async () => {
    const { identity, list } = serve();
    await openApp(path);
    await card();
    const next = pendingResponse();
    list.mockImplementation(() => next.promise);
    const before = list.mock.calls.length;
    identity.me = {
      ...identity.me,
      account: { ...identity.me.account, id: otherAccount.account.id },
    };
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(list.mock.calls.length).toBeGreaterThan(before);
    });
    expect(screen.queryByText(team.title)).toBeNull();
    next.resolve(
      HttpResponse.json({ items: [room(5, '另一個帳號的隊伍', scope)], next_cursor: null }),
    );
    await card('另一個帳號的隊伍');
    expect(screen.queryByText(team.title)).toBeNull();
  });

  it('被移出公會時立即收起，移出前送出的清單晚到也不顯示', async () => {
    const { list, state } = serve();
    await openApp(path);
    await card();
    const late = pendingResponse();
    list.mockImplementation(() => late.promise);
    const before = list.mock.calls.length;
    emit('parties.changed', { party_id: team.id, revision: 3 });
    await waitFor(() => {
      expect(list.mock.calls.length).toBeGreaterThan(before);
    });
    state.joined = false;
    revoke();
    expect(screen.queryByText(team.title)).toBeNull();
    late.resolve(HttpResponse.json({ items: [team], next_cursor: null }));
    await screen.findByText('一起練等');
    expect(screen.queryByText(team.title)).toBeNull();
  });
});

describe('在公會頁建立隊伍', () => {
  it('固定送出本會的一般隊伍，說明誰看得到，成功後進入房間', async () => {
    const { create, identity } = serve();
    serveParty(detail);
    const { router } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '建立隊伍' }));
    await screen.findByRole('dialog', { name: '建立公會隊伍' });
    expect(screen.getByText('只有「楓之旅人」的成員看得到這支隊伍。')).toBeTruthy();
    expect(screen.queryByRole('group', { name: '隊伍類型' })).toBeNull();
    fireEvent.click(dialog('建立公會隊伍').getByRole('button', { name: '取消' }));
    fireEvent.click(await fill());
    await screen.findByRole('heading', { name: team.title });
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      ...scope,
      kind: 'STANDARD',
      title: team.title,
      leader_character_id: identity.me.character?.id,
    });
    expect(router.state.location.pathname).toBe('/parties/' + team.id);
  });

  it('取消後再開啟時保留內容，離開分頁才清空', async () => {
    const { create } = serve();
    const { router } = await openApp(path);
    const name = () => dialog('建立公會隊伍').getByLabelText<HTMLInputElement>('房間名稱').value;
    await fill('1234');
    fireEvent.click(button('上一步'));
    fireEvent.click(dialog('建立公會隊伍').getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button('建立隊伍'));
    expect(name()).toBe(team.title);
    expect(screen.getByDisplayValue('1234')).toBeTruthy();
    fireEvent.click(dialog('建立公會隊伍').getByRole('button', { name: '取消' }));
    fireEvent.click(screen.getByRole('link', { name: '公會介紹' }));
    await screen.findByText('一起練等');
    await act(() => router.navigate({ to: path as never }));
    await card();
    fireEvent.click(button('建立隊伍'));
    await screen.findByRole('dialog', { name: '建立公會隊伍' });
    expect(name()).toBe('');
    expect(screen.queryByDisplayValue('1234')).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('只有角色清單讀不到時，照原本選的分身送出', async () => {
    const { create } = serve();
    serveParty(detail);
    const { client } = await openApp(path);
    await fill();
    fireEvent.click(button('加入我的角色，第 2 席'));
    const failed = vi.fn(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    server.use(http.get(base + '/me/characters', failed));
    // 重讀失敗會沿用先前的清單，清除後再讀才是讀不到。
    await act(() => client.resetQueries({ queryKey: ['identity', 'characters'] }));
    expect(failed).toHaveBeenCalled();
    expect(dialog('設定空位').getByText('青嵐')).toBeTruthy();
    fireEvent.click(button('建立房間'));
    await screen.findByRole('heading', { name: team.title });
    expect(create.mock.calls[0]?.[0]).toMatchObject(scope);
    expect(create.mock.calls[0]?.[0].slots?.[1]?.character_id).toBe(roles.aoi.id);
  });

  it.each(['內容沒變', '改過席位', '改過密碼'])(
    '沒收到結果時留在原視窗，不自動重送，%s時再按一次',
    async (change) => {
      const { create } = serve();
      serveParty(detail);
      create.mockImplementationOnce(() => HttpResponse.error());
      await openApp(path);
      fireEvent.click(await fill('1234'));
      await dialog('設定空位').findByText('無法連線到伺服器，請確認網路後再試');
      if (change === '改過席位') fireEvent.click(button('減少一席'));
      if (change === '改過密碼') {
        fireEvent.click(button('上一步'));
        fireEvent.change(dialog('建立公會隊伍').getByLabelText('房間密碼'), {
          target: { value: 'maple' },
        });
        fireEvent.click(button('下一步'));
        await screen.findByRole('dialog', { name: '設定空位' });
      }
      expect(create).toHaveBeenCalledOnce();
      fireEvent.click(button('建立房間'));
      await screen.findByRole('heading', { name: team.title });
      const [first, second] = create.mock.calls;
      expect(first?.[1]).toBeTruthy();
      if (change === '內容沒變') expect(second).toEqual(first);
      else expect(second?.[1]).not.toBe(first?.[1]);
    },
  );

  it('沒收到結果後重新連線，仍是同一次會籍時以同一把鍵再送', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { create } = serve();
    serveParty(detail);
    create.mockImplementationOnce(() => HttpResponse.error());
    await openApp(path);
    act(() => {
      FakeSocket.last.accept();
    });
    fireEvent.click(await fill('1234'));
    await dialog('設定空位').findByText('無法連線到伺服器，請確認網路後再試');
    await reconnect();
    // 核對期間視窗暫時收起，確認後內容還在。
    await waitFor(() => {
      expect(button('建立房間').disabled).toBe(false);
    });
    fireEvent.click(button('建立房間'));
    await screen.findByRole('heading', { name: team.title });
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
  });

  it('切回前景時收起視窗，確認仍是同一次會籍後，設定到一半的席位條件還在', async () => {
    const { create, state } = serve();
    serveParty(detail);
    await openApp(path);
    await fill();
    fireEvent.click(button('設條件，第 2 席'));
    const form = () => dialog('設定第 2 席條件');
    fireEvent.change(form().getByLabelText('空位備註'), { target: { value: '請先練到滿' } });
    const gate = pendingResponse();
    server.use(http.get(base + '/me/guilds', () => gate.promise, { once: true }));
    refocus();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    gate.resolve(
      HttpResponse.json({
        items: [{ ...guild, my_role: state.role, joined_at: state.joinedAt }],
        next_cursor: null,
      }),
    );
    await screen.findByRole('dialog', { name: '設定第 2 席條件' });
    expect(form().getByLabelText<HTMLInputElement>('空位備註').value).toBe('請先練到滿');
    fireEvent.click(form().getByRole('button', { name: '儲存' }));
    await waitFor(() => {
      expect(button('建立房間').disabled).toBe(false);
    });
    fireEvent.click(button('建立房間'));
    await screen.findByRole('heading', { name: team.title });
    expect(create.mock.calls[0]?.[0].slots?.[1]).toMatchObject({ note: '請先練到滿' });
  });

  it('送出後才升職時不導頁，建好的隊伍出現在清單', async () => {
    const { create, identity, list, state } = serve();
    const { router } = await openApp(path);
    const submit = await fill();
    const late = pendingResponse();
    create.mockImplementation(() => late.promise);
    fireEvent.click(submit);
    await waitFor(() => {
      expect(create).toHaveBeenCalledOnce();
    });
    state.role = 'OFFICER';
    emit('guild.member_role_changed', {
      guild_id: guild.id,
      account_id: identity.me.account.id,
      role: 'OFFICER',
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    list.mockImplementation(() =>
      HttpResponse.json({ items: [room(5, '剛建立的隊伍', scope)], next_cursor: null }),
    );
    late.resolve(HttpResponse.json(detail, { status: 201 }));
    await card('剛建立的隊伍');
    expect(router.state.location.pathname).toBe(home);
    expect(create).toHaveBeenCalledOnce();
  });

  it.each(['重新入會', '升職', '收到其他分頁的身分通知'])(
    '填寫期間%s時關閉視窗，不沿用先前的內容',
    async (change) => {
      const { create, identity, state } = serve();
      await openApp(path);
      await fill('1234');
      if (change === '收到其他分頁的身分通知') {
        act(() => {
          notifySessionChanged();
        });
      } else if (change === '升職') {
        state.role = 'OFFICER';
        emit('guild.member_role_changed', {
          guild_id: guild.id,
          account_id: identity.me.account.id,
          role: 'OFFICER',
        });
      } else {
        state.joinedAt = '2026-12-28T00:00:00Z';
        revoke();
      }
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(button('建立隊伍').disabled).toBe(false);
      });
      fireEvent.click(button('建立隊伍'));
      await screen.findByRole('dialog', { name: '建立公會隊伍' });
      expect(dialog('建立公會隊伍').getByLabelText<HTMLInputElement>('房間名稱').value).toBe('');
      expect(screen.queryByDisplayValue('1234')).toBeNull();
      expect(create).not.toHaveBeenCalled();
    },
  );

  it('送出前發現已換帳號時不送出，關閉視窗', async () => {
    const { create, identity } = serve();
    await openApp(path);
    const submit = await fill();
    identity.me = {
      ...identity.me,
      account: { ...identity.me.account, id: otherAccount.account.id },
    };
    fireEvent.click(submit);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '設定空位' })).toBeNull();
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('按下後才開始重新核對會籍時不送出，說明後再按一次才建立', async () => {
    const { create, identity } = serve();
    serveParty(detail);
    const { client } = await openApp(path);
    const submit = await fill();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const check = pendingResponse();
    const confirm = vi.fn(() => check.promise);
    server.use(http.get(base + '/me', confirm, { once: true }));
    fireEvent.click(submit);
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledOnce();
    });
    const gate = pendingResponse();
    const memberships = vi.fn(() => gate.promise);
    server.use(http.get(base + '/me/guilds', memberships, { once: true }));
    act(() => {
      void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
    });
    check.resolve(HttpResponse.json(identity.me));
    await dialog('設定空位').findByText('公會資料已變更，請重新確認。');
    expect(create).not.toHaveBeenCalled();
    gate.resolve(
      HttpResponse.json({
        items: [{ ...guild, my_role: 'MEMBER', joined_at: guild.created_at }],
        next_cursor: null,
      }),
    );
    await waitFor(() => {
      expect(submit.disabled).toBe(false);
    });
    fireEvent.click(submit);
    await screen.findByRole('heading', { name: team.title });
    expect(create).toHaveBeenCalledOnce();
  });

  it('會籍還在重新核對時不能送出', async () => {
    const { create } = serve();
    const { client } = await openApp(path);
    const submit = await fill();
    const gate = pendingResponse();
    server.use(http.get(base + '/me/guilds', () => gate.promise, { once: true }));
    act(() => {
      void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
    });
    await waitFor(() => {
      expect(submit.disabled).toBe(true);
    });
    fireEvent.click(submit);
    gate.resolve(
      HttpResponse.json({
        items: [{ ...guild, my_role: 'MEMBER', joined_at: guild.created_at }],
        next_cursor: null,
      }),
    );
    await waitFor(() => {
      expect(submit.disabled).toBe(false);
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('後端確認已不是成員時收起受限內容', async () => {
    const { create, state } = serve();
    await openApp(path);
    const submit = await fill();
    create.mockImplementation(() => {
      state.joined = false;
      return problem(404, 'PARTY_NOT_FOUND');
    });
    fireEvent.click(submit);
    await screen.findByText('一起練等');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('link', { name: '公會隊伍' })).toBeNull();
    expect(create).toHaveBeenCalledOnce();
  });

  it('席位上的分身已刪除時留在視窗說明，不影響會籍', async () => {
    const { create } = serve();
    create.mockImplementation(() => problem(404, 'IDENTITY_CHARACTER_NOT_FOUND'));
    await openApp(path);
    fireEvent.click(await fill());
    await dialog('設定空位').findByText('這個角色已刪除或不存在。');
    expect(screen.getByText(team.title)).toBeTruthy();
  });

  it('操作太頻繁時關閉視窗後繼續倒數', async () => {
    const { create } = serve();
    create.mockImplementation(() => limited());
    await openApp(path);
    fireEvent.click(await fill());
    await dialog('設定空位').findByRole('alert');
    fireEvent.click(dialog('設定空位').getByRole('button', { name: '關閉' }));
    expect(button('建立隊伍').disabled).toBe(true);
    expect(screen.getByText(/秒後可重試/)).toBeTruthy();
  });
});

describe('公會的密碼房', () => {
  const locked = { ...detail, requires_password: true };

  it('在公會頁要求密碼，輸入錯誤留在視窗，正確後進入房間並能直接入席', async () => {
    serve();
    const { join, verify, visit } = serveParty(locked, {
      password: '1234',
      characters: [roles.hoshino],
    });
    const { router } = await openApp(path);
    fireEvent.click(await card());
    const input = await screen.findByLabelText('房間密碼');
    expect(router.state.location.pathname).toBe(home);
    fireEvent.change(input, { target: { value: '9999' } });
    fireEvent.click(button('確認'));
    await screen.findByText('密碼錯誤，請再試一次。');
    fireEvent.change(input, { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await screen.findByRole('heading', { name: team.title });
    expect(router.state.location.pathname).toBe('/parties/' + team.id);
    expect(visit).toHaveBeenCalledTimes(2);
    expect(verify.mock.calls.map(([body]) => body)).toEqual([
      { password: '9999' },
      { password: '1234' },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 2 席' }));
    await screen.findByText('已入隊');
    expect(join.mock.calls[0]?.[0]).toEqual({
      character_id: roles.hoshino.id,
      slot_id: detail.slots[1]?.id,
    });
  });

  it('取消輸入時留在公會頁', async () => {
    serve();
    const { visit } = serveParty(locked, { password: '1234' });
    const { router } = await openApp(path);
    fireEvent.click(await card());
    await screen.findByLabelText('房間密碼');
    fireEvent.click(dialog('請輸入房間密碼').getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await card()).disabled).toBe(false);
    expect(router.state.location.pathname).toBe(home);
    expect(visit).not.toHaveBeenCalled();
  });

  it('驗證前送出的讀取較晚回覆時，不採用要求密碼的舊結果', async () => {
    serve();
    const { read, verify, visit } = serveParty(locked, { password: '1234' });
    const late = pendingResponse();
    visit.mockImplementation(() => {
      read.mockImplementation(() =>
        verify.mock.calls.length ? HttpResponse.json(locked) : late.promise,
      );
      return problem(409, 'PARTY_JOIN_METHOD_INVALID');
    });
    const { router } = await openApp(path);
    fireEvent.click(await card());
    fireEvent.change(await screen.findByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await screen.findByRole('heading', { name: team.title });
    await act(async () => {
      late.resolve(problem(403, 'PARTY_PASSWORD_REQUIRED'));
      await late.promise;
    });
    expect(screen.getByRole('heading', { name: team.title })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/parties/' + team.id);
  });

  it('驗證密碼時斷線，再按一次沿用同一把鍵', async () => {
    serve();
    const { verify } = serveParty(locked, { password: '1234' });
    verify.mockImplementationOnce(() => HttpResponse.error());
    await openApp(path);
    fireEvent.click(await card());
    fireEvent.change(await screen.findByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await screen.findByText('無法連線到伺服器，請確認網路後再試');
    fireEvent.click(button('確認'));
    await screen.findByRole('heading', { name: team.title });
    expect(verify.mock.calls[0]?.[1]).toBeTruthy();
    expect(verify.mock.calls[1]).toEqual(verify.mock.calls[0]);
  });

  it('輸入期間隊長取消密碼時直接進入房間', async () => {
    serve();
    const { verify, read } = serveParty(locked, { password: '1234' });
    await openApp(path);
    fireEvent.click(await card());
    fireEvent.change(await screen.findByLabelText('房間密碼'), { target: { value: '1234' } });
    verify.mockImplementation(() => {
      read.mockImplementation(() => HttpResponse.json(detail));
      return problem(409, 'PARTY_PASSWORD_NOT_REQUIRED');
    });
    fireEvent.click(button('確認'));
    await screen.findByRole('heading', { name: team.title });
  });

  it('從網址開啟時在大廳要求密碼，驗證後進入房間', async () => {
    serve();
    const { verify } = serveParty(locked, { password: '1234' });
    const { router } = await openApp('/parties/' + team.id);
    fireEvent.change(await screen.findByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await screen.findByRole('heading', { name: team.title });
    expect(router.state.location.pathname).toBe('/parties/' + team.id);
    expect(verify).toHaveBeenCalledOnce();
  });

  it('輸入期間只有本會失去會籍才關閉視窗', async () => {
    const { state } = serve();
    serveParty(locked, { password: '1234' });
    await openApp(path);
    fireEvent.click(await card());
    const input = await screen.findByLabelText('房間密碼');
    fireEvent.change(input, { target: { value: '1234' } });
    revoke(other);
    expect(screen.getByDisplayValue('1234')).toBe(input);
    state.joined = false;
    revoke();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '請輸入房間密碼' })).toBeNull();
    });
    await screen.findByText('一起練等');
  });

  it('房間已經看不到時留在公會頁說明', async () => {
    serve();
    const { read } = serveParty(detail);
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    const { router } = await openApp(path);
    fireEvent.click(await card());
    await screen.findByText('這間房已關閉或不再公開。');
    expect(router.state.location.pathname).toBe(home);
  });
});

describe('公會房間頁', () => {
  const strict = slot(2, { min_level: 160 });
  const open = slot(3);
  const managed = { ...detail.viewer, is_manager: true };

  it('幹部不是房主時照一般成員的規則申請，不直接放入角色', async () => {
    serve({ role: 'OFFICER' });
    const { apply, editSlot } = serveParty(
      party(2, { ...scope, requires_approval: true, viewer: managed }, [strict, open]),
      { characters: [roles.hoshino, roles.aoi] },
    );
    await openApp('/parties/' + team.id);
    await screen.findByRole('button', { name: '關閉房間' });
    // 星野凜 156 級不符合，只有青嵐可以申請第 2 席。
    fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 2 席' }));
    await screen.findByText('申請已送出');
    expect(apply.mock.calls[0]?.[0]).toMatchObject({
      character_id: roles.aoi.id,
      preferred_slot_id: strict.id,
    });
    expect(editSlot).not.toHaveBeenCalled();
  });

  it('幹部看得到別人的密碼房，加入時才要求密碼', async () => {
    serve({ role: 'OFFICER' });
    const { join } = serveParty(
      party(2, { ...scope, requires_password: true, viewer: managed }, [open]),
      { password: '1234', characters: [roles.hoshino] },
    );
    join.mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    await openApp('/parties/' + team.id);
    fireEvent.click(await screen.findByRole('button', { name: /^加入隊伍/ }));
    const input = await screen.findByLabelText('房間密碼');
    // 遭拒後房間會先收起再重讀。
    await screen.findByRole('button', { name: /^加入隊伍/ });
    fireEvent.change(input, { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await screen.findByText('已入隊');
    expect(join.mock.calls.map(([body]) => body.password)).toEqual([undefined, '1234']);
  });

  it('查看別人的房間時升為幹部，重讀後可以管理', async () => {
    const { identity } = serve();
    const { state } = serveParty(detail);
    await openApp('/parties/' + team.id);
    await screen.findByRole('heading', { name: team.title });
    expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
    state.party = { ...state.party, viewer: managed };
    emit('guild.member_role_changed', {
      guild_id: guild.id,
      account_id: identity.me.account.id,
      role: 'OFFICER',
    });
    await screen.findByRole('button', { name: '關閉房間' });
  });

  it('房主直接放入自己的其他角色，不受條件限制', async () => {
    serve();
    const { apply, editSlot, state } = serveParty(
      party(2, { ...scope, requires_approval: true }, [strict]),
      { characters: [roles.hoshino, roles.aoi] },
    );
    const [first, ...rest] = state.party.slots;
    state.party = {
      ...state.party,
      viewer: { ...managed, is_member: true },
      slots: [{ ...slot(1), ...first, member: seated(roles.aoi, { role: 'LEADER' }) }, ...rest],
    };
    await openApp('/parties/' + team.id);
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 2 席' }));
    await waitFor(() => {
      expect(editSlot).toHaveBeenCalledOnce();
    });
    expect(editSlot.mock.calls[0]?.[1]).toEqual({ character_id: roles.hoshino.id });
    expect(apply).not.toHaveBeenCalled();
  });

  it('還沒入隊的成員也會收到房間的變動', async () => {
    serve();
    const { read, state } = serveParty(detail);
    await openApp('/parties/' + team.id);
    await screen.findByRole('heading', { name: team.title });
    const before = read.mock.calls.length;
    state.party = { ...state.party, title: '改過的名稱', revision: 5 };
    emit('parties.changed', { party_id: team.id, revision: 5 });
    await screen.findByRole('heading', { name: '改過的名稱' });
    expect(read.mock.calls.length).toBeGreaterThan(before);
    expect(FakeSocket.last.rooms('subscribe')).toContain('guild:' + guild.id);
  });

  it('公會已經訂閱時，讀完房間到開啟頁面之間的變動仍會補讀', async () => {
    serve();
    const { read, state } = serveParty(detail);
    await openApp(path);
    await card();
    act(() => {
      FakeSocket.last.accept();
    });
    answer('guild:' + guild.id);
    read.mockImplementationOnce(() => {
      const before = state.party;
      state.party = { ...before, title: '改過的名稱', revision: 5 };
      return HttpResponse.json(before);
    });
    // 剛連上時會重新核對會籍，確認後才能進入。
    await waitFor(() => {
      expect(button(new RegExp(team.title)).disabled).toBe(false);
    });
    fireEvent.click(await card());
    await screen.findByRole('heading', { name: '改過的名稱' });
  });

  it('公會的訂閱遭拒時收起房間，重讀受限也不留下舊內容', async () => {
    serve();
    const { read } = serveParty(detail);
    // 讀不到會籍清單時聊天室不會訂閱公會，只有房間頁能得知已經不是成員。
    server.use(http.get(base + '/me/guilds', () => limited()));
    await openApp('/parties/' + team.id);
    await screen.findByRole('heading', { name: team.title });
    act(() => {
      FakeSocket.last.accept();
    });
    read.mockImplementation(() => limited());
    answer('guild:' + guild.id, 'ACCESS_FORBIDDEN');
    await screen.findByRole('button', { name: /秒後可重試/ });
    expect(screen.queryByText(team.title)).toBeNull();
  });

  it('幹部不在隊而房間隱藏時，操作太頻繁仍顯示倒數', async () => {
    serve({ role: 'OFFICER' });
    const { edit } = serveParty(
      party(2, { ...scope, viewer: managed, status: 'HIDDEN', hidden_reason: 'MANUAL' }, [open]),
    );
    edit.mockImplementation(() => limited());
    await openApp('/parties/' + team.id);
    fireEvent.click(await screen.findByRole('button', { name: '重新公開' }));
    await screen.findByText(/^\d+ 秒後可重試$/);
  });

  it('離開密碼房後看不到內容時直接回到大廳，不要求密碼', async () => {
    serve();
    const mine = slot(2, { member: seated(roles.hoshino) });
    const { leave } = serveParty(
      party(
        2,
        { ...scope, requires_password: true, viewer: { ...detail.viewer, is_member: true } },
        [mine],
      ),
      { password: '1234', characters: [roles.hoshino] },
    );
    const { router } = await openApp('/parties/' + team.id);
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(leave).toHaveBeenCalledOnce();
    await screen.findByText('目前沒有房間');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
