import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { IdentityProvider } from '../identity';
import {
  base,
  guest,
  limited,
  member,
  pendingResponse,
  problem,
  serveMember,
} from '../identity/fixtures';
import { room as partyRoom } from '../party/fixtures';
import { button, openApp } from '../../mocks/app';
import { FakeSocket } from '../../mocks/fake-socket';
import { input, reconnect, type } from '../../mocks/chat';
import type { components } from '../../contract/openapi.gen';
import { createQueryClient } from '../../shared/api';
import { useRealtimeConnection } from '../../shared/realtime';
import { GuildDirectory } from './components/guild-directory';
import { GuildHome } from './components/guild-home';
import { GuildRoster } from './components/guild-roster';

const id = '01a23ecd-d6b0-7a12-8256-2496582960b1';
const path = '/guilds/' + id;
const summary = {
  id,
  name: '晨曦',
  join_mode: 'APPROVAL',
  description_html: null,
  member_count: 2,
  icon_version: null,
  capacity: null,
  min_level: 0,
  created_at: '2026-12-18T08:00:00Z',
  updated_at: '2026-12-19T08:00:00Z',
} satisfies components['schemas']['GuildSummaryResponse'];
const guild = {
  ...summary,
  my_role: 'LEADER',
  officers: [],
  created_by: null,
} satisfies components['schemas']['GuildDetailResponse'];

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function click(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

it.each(['入會', '婉拒', '第二頁婉拒'])(
  '%s結果不明且詳情重讀失敗，身分及目標確認後沿用原內容與鍵',
  async (operation) => {
    const join = operation === '入會';
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const viewport = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
    const second = operation === '第二頁婉拒';
    const target = {
      id: 'request',
      account_id: 'applicant',
      display_name: '初雪',
      player_code: null,
      created_at: '2026-12-29T10:00:00Z',
    };
    const next = pendingResponse();
    const resume = vi.fn(() => next.promise);
    const extra = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
    const requests = base + path + '/join-requests';
    const sent: { body: unknown; key: string | null }[] = [];
    let failed = false;
    async function submit({ request }: { request: Request }) {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      if (sent.length === 1) {
        failed = true;
        return HttpResponse.error();
      }
      return join
        ? HttpResponse.json({ status: 'JOINED' })
        : new HttpResponse(null, { status: 204 });
    }
    server.use(
      http.get(base + '/me', () => HttpResponse.json({ ...member, character: guest.character })),
      http.get(base + '/me/guilds', () =>
        HttpResponse.json({
          items: join ? [] : [{ ...summary, my_role: 'LEADER', joined_at: summary.created_at }],
          next_cursor: null,
        }),
      ),
      http.get(base + '/me/characters', () =>
        HttpResponse.json({ items: [guest.character], next_cursor: null }),
      ),
      http.get(base + path, () =>
        failed
          ? problem(400, 'GUILD_INVALID')
          : HttpResponse.json({
              ...guild,
              join_mode: join ? 'PASSWORD' : 'APPROVAL',
              my_role: join ? null : 'LEADER',
            }),
      ),
      http.get(base + path + '/members', () => HttpResponse.json({ items: [], next_cursor: null })),
      http.get(requests, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === 'unused') return extra();
        if (second && !cursor)
          return HttpResponse.json({
            items: [{ ...target, id: 'first', account_id: 'first', display_name: '秋風' }],
            next_cursor: 'next',
          });
        if (second && sent.length && !failed) return resume();
        return HttpResponse.json({ items: [target], next_cursor: null });
      }),
      http.post(requests, submit),
      http.patch(requests + '/request', submit),
    );
    const { client } = await openApp(join ? path : path + '/members');
    await within(screen.getByRole('main')).findByText('晨曦');
    if (join) {
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      await click('輸入密碼');
    } else {
      const row = (await screen.findByText('初雪')).closest('li');
      if (!row) throw new Error('找不到申請列');
      fireEvent.click(within(row).getByRole('button', { name: '婉拒' }));
    }
    const field = join ? '公會密碼' : '婉拒原因（選填）';
    const value = join ? 'winter' : '名額不足';
    fireEvent.change(await screen.findByLabelText(field), { target: { value } });
    await click(join ? '加入公會' : '確認婉拒');
    await screen.findByText('無法取得公會。');
    expect(screen.queryByLabelText(field)).toBeNull();
    expect(screen.queryByText('初雪')).toBeNull();
    // 排除清單捲到底部時的自動載入，只靠表單復原找回先前的目標。
    if (second) viewport.mockReturnValue(0);
    failed = false;
    await click('重試');
    if (second) {
      await waitFor(() => {
        expect(resume).toHaveBeenCalledOnce();
      });
      expect(screen.queryByLabelText(field)).toBeNull();
      expect(sent).toHaveLength(1);
      next.resolve(HttpResponse.json({ items: [target], next_cursor: 'unused' }));
    }
    await screen.findByRole('button', { name: '核對結果' });
    expect(screen.getByLabelText<HTMLInputElement>(field).value).toBe(value);
    expect(extra).not.toHaveBeenCalled();
    await click('核對結果');
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[0]?.key).toBeTruthy();
    expect(sent[0]?.body).toEqual(join ? { password: value } : { action: 'reject', reason: value });
    expect(sent[1]).toEqual(sent[0]);
  },
);

const roster = path + '/members';

it('公會清單受限且先確認非成員，尚未載入的在隊清單不能恢復舊隊聊', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
  const team = partyRoom(3, '原公會隊聊', { scope: 'GUILD', guild_id: id });
  const other = partyRoom(4, '另一公會隊聊', { scope: 'GUILD', guild_id: member.account.id });
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  const first = pendingResponse();
  const detail = pendingResponse();
  const mine = vi.fn<() => Response | Promise<Response>>(() => page([other]));
  mine.mockImplementationOnce(() => first.promise);
  server.use(
    http.get(base + '/guilds', () => page([])),
    http.get(base + '/me/guilds', () => limited()),
    http.get(base + path, () => detail.promise),
    http.get(base + '/parties', ({ request }) =>
      new URL(request.url).searchParams.has('mine') ? mine() : undefined,
    ),
  );
  const { client } = await openApp(path);
  await waitFor(() => {
    expect(mine).toHaveBeenCalledOnce();
  });
  detail.resolve(HttpResponse.json({ ...guild, my_role: null }));
  await waitFor(() => {
    expect(client.isFetching({ queryKey: ['guild', 'detail', id] })).toBe(0);
  });
  const chats = within(screen.getByRole('complementary', { name: '社群' }));
  const seen = vi.fn();
  const view = new MutationObserver(() => {
    if (chats.queryByRole('button', { name: team.title })) seen();
  });
  view.observe(document.body, { childList: true, subtree: true });
  first.resolve(page([team, other]));
  await chats.findByRole('button', { name: other.title });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  view.disconnect();
  expect(seen).not.toHaveBeenCalled();
  expect(chats.getByRole('button', { name: other.title })).toBeTruthy();
  expect(mine).toHaveBeenCalledTimes(2);
});

it.each(['非成員', '公會不存在'])(
  '未取得公會清單但詳情確認%s，仍只撤下該會隊聊',
  async (result) => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    serveMember();
    const team = partyRoom(3, '原公會隊聊', { scope: 'GUILD', guild_id: id });
    const other = partyRoom(4, '另一公會隊聊', { scope: 'GUILD', guild_id: member.account.id });
    const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
    const detail = vi.fn(() =>
      result === '非成員'
        ? HttpResponse.json({ ...guild, my_role: null })
        : problem(404, 'GUILD_NOT_FOUND'),
    );
    let failed = false;
    server.use(
      http.get(base + '/guilds', () => page([])),
      http.get(base + '/me/applications', () => page([])),
      http.get(base + '/me/guilds', () => problem(400, 'GUILD_INVALID')),
      http.get(base + path, () => detail()),
      http.get(base + '/parties', () =>
        failed ? problem(400, 'REQUEST_VALIDATION_FAILED') : page([team, other]),
      ),
    );
    const { client, router } = await openApp('/me/parties');
    const chats = within(screen.getByRole('complementary', { name: '社群' }));
    await chats.findByRole('button', { name: team.title });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    failed = true;
    await act(() => router.navigate({ to: '/guilds/$guildId', params: { guildId: id } }));
    await waitFor(() => {
      expect(detail).toHaveBeenCalled();
      expect(chats.queryByRole('button', { name: team.title })).toBeNull();
      expect(chats.getByRole('button', { name: other.title })).toBeTruthy();
    });
  },
);

it.each([
  ['舊清單', '公會不存在'],
  ['舊清單', '非成員'],
  ['新會籍', '公會不存在'],
  ['新會籍', '非成員'],
])('原本只有乙會，%s與甲會詳情「%s」交錯時，以較新的確認為準', async (list, status) => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
  const fresh = list === '新會籍';
  const first = { ...summary, my_role: 'MEMBER', joined_at: summary.created_at };
  const second = { ...first, id: member.account.id, name: '乙會' };
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  const roster = pendingResponse();
  const detail = pendingResponse();
  const read = vi.fn<() => Response | Promise<Response>>(() => limited());
  read.mockImplementationOnce(() => detail.promise);
  const mine = vi.fn<() => Response | Promise<Response>>(() => page([second]));
  server.use(
    http.get(base + '/guilds', () => page([])),
    http.get(base + '/me/guilds', () => mine()),
    http.get(base + path, () => read()),
    http.get(base + '/guilds/:id/messages', () => page([])),
  );
  const { client, router } = await openApp('/');
  const chats = within(screen.getByRole('complementary', { name: '社群' }));
  const shown = () => chats.queryByRole('button', { name: first.name });
  await chats.findByRole('button', { name: second.name });
  await waitFor(() => {
    expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(0);
  });
  mine.mockClear();
  mine
    .mockImplementationOnce(() => roster.promise)
    .mockImplementation(() => page(fresh ? [second, first] : [second]));
  await act(() => router.navigate({ to: '/guilds/$guildId', params: { guildId: id } }));
  await waitFor(() => {
    expect(read).toHaveBeenCalled();
  });
  void client.invalidateQueries({ queryKey: ['guild', 'mine'] }, { cancelRefetch: false });
  await waitFor(() => {
    expect(mine).toHaveBeenCalledOnce();
  });
  const seen = vi.fn();
  const view = new MutationObserver(() => {
    if (shown()) seen();
  });
  const outcome = () =>
    status === '非成員'
      ? HttpResponse.json({ ...guild, my_role: null })
      : problem(404, 'GUILD_NOT_FOUND');
  if (fresh) {
    roster.resolve(page([second, first]));
    await waitFor(() => {
      expect(shown()).toBeTruthy();
    });
    detail.resolve(outcome());
  } else {
    view.observe(document.body, { childList: true, subtree: true });
    detail.resolve(outcome());
    await waitFor(() => {
      expect(client.isFetching({ queryKey: ['guild', 'detail', id] })).toBe(0);
    });
    roster.resolve(page([second, first]));
  }
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  view.disconnect();
  expect(seen).not.toHaveBeenCalled();
  expect(!!shown()).toBe(fresh);
  expect(chats.getByRole('button', { name: second.name })).toBeTruthy();
  expect(mine.mock.calls.length).toBeLessThanOrEqual(2);
});

it('首份公會清單讀取中先確認非成員，清單仍列出該會時重讀一次，不短暫開放聊天', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
  const first = { ...summary, my_role: 'MEMBER', joined_at: summary.created_at };
  const second = { ...first, id: member.account.id, name: '乙會' };
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  const roster = pendingResponse();
  const mine = vi.fn<() => Response | Promise<Response>>(() => page([second]));
  mine.mockImplementationOnce(() => roster.promise);
  server.use(
    http.get(base + '/guilds', () => page([])),
    http.get(base + '/me/guilds', () => mine()),
    http.get(base + path, () => problem(404, 'GUILD_NOT_FOUND')),
    http.get(base + '/guilds/:id/messages', () => page([])),
  );
  const { client } = await openApp(path);
  await waitFor(() => {
    expect(mine).toHaveBeenCalledOnce();
    expect(client.getQueryCache().findAll({ queryKey: ['guild', 'detail'] })).toHaveLength(1);
    expect(client.isFetching({ queryKey: ['guild', 'detail', id] })).toBe(0);
  });
  const chats = within(screen.getByRole('complementary', { name: '社群' }));
  const seen = vi.fn();
  const view = new MutationObserver(() => {
    if (chats.queryByRole('button', { name: first.name })) seen();
  });
  view.observe(document.body, { childList: true, subtree: true });
  roster.resolve(page([first, second]));
  await chats.findByRole('button', { name: second.name });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  view.disconnect();
  expect(seen).not.toHaveBeenCalled();
  expect(mine).toHaveBeenCalledTimes(2);
});

it.each([
  ['仍是成員', 'MEMBER'],
  ['已非成員', null],
])('成員名單的拒絕晚於清單重新確認時，以重讀的詳情為準（%s）', async (_, role) => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
  const first = { ...summary, my_role: 'MEMBER', joined_at: summary.created_at };
  const second = { ...first, id: member.account.id, name: '乙會' };
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  const denied = pendingResponse();
  const detail = vi.fn(() => HttpResponse.json({ ...guild, my_role: 'MEMBER' as string | null }));
  const members = vi.fn<() => Response | Promise<Response>>(() => page([]));
  members.mockImplementationOnce(() => denied.promise);
  server.use(
    http.get(base + '/guilds', () => page([])),
    http.get(base + '/me/guilds', () => page([first, second])),
    http.get(base + path, () => detail()),
    http.get(base + roster, () => members()),
    http.get(base + '/guilds/:id/messages', () => page([])),
  );
  const { client } = await openApp(roster);
  const chats = within(screen.getByRole('complementary', { name: '社群' }));
  await chats.findByRole('button', { name: first.name });
  await waitFor(() => {
    expect(members).toHaveBeenCalledOnce();
  });
  await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
  const reread = pendingResponse();
  detail.mockClear();
  server.use(
    http.get(base + path, () => {
      detail();
      return reread.promise;
    }),
  );
  denied.resolve(problem(403, 'GUILD_FORBIDDEN'));
  await waitFor(() => {
    expect(detail).toHaveBeenCalled();
  });
  expect(chats.getByRole('button', { name: first.name })).toBeTruthy();
  if (!role) server.use(http.get(base + '/me/guilds', () => page([second])));
  reread.resolve(HttpResponse.json({ ...guild, my_role: role }));
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(!!chats.queryByRole('button', { name: first.name })).toBe(!!role);
  });
  expect(chats.getByRole('button', { name: second.name })).toBeTruthy();
});

it('首次成功的公會清單排除舊公會時，撤下該會隊聊並保留清單中的公會', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
  const team = partyRoom(3, '舊會內部團', { scope: 'GUILD', guild_id: id });
  const other = partyRoom(4, '仍有會籍的團', { scope: 'GUILD', guild_id: member.account.id });
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  let retry = false;
  const mine = vi.fn(() =>
    retry
      ? page([
          { ...summary, id: member.account.id, my_role: 'MEMBER', joined_at: summary.created_at },
        ])
      : problem(400, 'GUILD_INVALID'),
  );
  server.use(
    http.get(base + '/me/applications', () => page([])),
    http.get(base + '/me/guilds', () => mine()),
    http.get(base + '/parties', () =>
      retry ? problem(400, 'REQUEST_VALIDATION_FAILED') : page([team, other]),
    ),
  );
  const { client } = await openApp('/me/parties');
  const chats = within(screen.getByRole('complementary', { name: '社群' }));
  await chats.findByRole('button', { name: team.title });
  await waitFor(() => {
    expect(mine).toHaveBeenCalled();
    expect(client.isFetching()).toBe(0);
  });
  retry = true;
  mine.mockClear();
  await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
  await waitFor(() => {
    expect(mine).toHaveBeenCalled();
    expect(chats.queryByRole('button', { name: team.title })).toBeNull();
  });
  expect(chats.getByRole('button', { name: other.title })).toBeTruthy();
});

it('幹部清單被拒先清除隊伍管理資料，保留會員的對話與其他公會', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const { state } = serveMember();
  const account = state.me.account.id;
  const team = partyRoom(3, '本人管理的公會隊伍', { scope: 'GUILD', guild_id: id });
  const other = partyRoom(4, '另一個公會', { scope: 'GUILD', guild_id: account });
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  const pending = pendingResponse();
  const waiting = vi.fn(() => pending.promise);
  let denied = false;
  server.use(
    http.get(base + '/me/guilds', () =>
      page([{ ...summary, my_role: 'LEADER', joined_at: summary.created_at }]),
    ),
    http.get(base + path, () =>
      denied ? problem(400, 'GUILD_INVALID') : HttpResponse.json(guild),
    ),
    http.get(base + roster, () => page([])),
    http.get(base + path + '/join-requests', () => waiting()),
    http.get(base + '/parties', () => page([team, other])),
  );
  const { client } = await openApp(roster);
  await waitFor(() => {
    expect(waiting).toHaveBeenCalled();
  });
  const detail = (room: string) => ['party', 'detail', room, account];
  const queue = (room: string) => ['party', 'applications', room, 'queue', account];
  for (const item of [team, other]) {
    client.setQueryData(detail(item.id), { ...item, viewer: { is_manager: true } });
    client.setQueryData(queue(item.id), ['申請人']);
  }
  denied = true;
  pending.resolve(problem(403, 'GUILD_FORBIDDEN'));
  await waitFor(() => {
    expect(client.getQueryData(queue(team.id))).toBeUndefined();
  });
  expect(client.getQueryData(detail(team.id))).toBeUndefined();
  expect(client.getQueryData(queue(other.id))).toEqual(['申請人']);
  expect(client.getQueryData(['party', 'mine', 'rooms', account])).toEqual([team, other]);
});

it.each(['離開公會', '解散公會', '重讀已加入清單', '公會聊天被拒'])(
  '%s確認會籍失效，即使沒有推播且隊伍重讀失敗也立即移除本會隊聊',
  async (action) => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    serveMember();
    const team = partyRoom(3, '晨曦內部團', { scope: 'GUILD', guild_id: id });
    const other = partyRoom(4, '別會龍王團', { scope: 'GUILD', guild_id: member.account.id });
    const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
    const membership = { ...summary, my_role: 'LEADER', joined_at: summary.created_at };
    const otherMembership = { ...membership, id: member.account.id, name: '另一公會' };
    const history = pendingResponse();
    const readChat = vi.fn(() => history.promise);
    let joined = true;
    const leave = () => {
      joined = false;
      return new HttpResponse(null, { status: 204 });
    };
    server.use(
      http.get(base + '/guilds', () => page([])),
      http.get(base + '/me/guilds', () =>
        page(joined ? [membership, otherMembership] : [otherMembership]),
      ),
      http.get(base + path, () =>
        HttpResponse.json({ ...guild, my_role: joined ? 'LEADER' : null }),
      ),
      http.get(base + roster, () => page([])),
      http.get(base + path + '/join-requests', () => page([])),
      http.get(base + path + '/messages', () =>
        action === '公會聊天被拒' ? readChat() : page([]),
      ),
      http.get(base + '/parties', () =>
        joined ? page([team, other]) : problem(400, 'REQUEST_VALIDATION_FAILED'),
      ),
      http.delete(base + roster + '/me', leave),
      http.delete(base + path, leave),
    );
    const { client } = await openApp(action === '離開公會' ? roster : path);
    const chats = within(screen.getByRole('complementary', { name: '社群' }));
    await chats.findByRole('button', { name: team.title });
    if (action === '公會聊天被拒') {
      act(() => {
        FakeSocket.last.accept();
      });
      fireEvent.click(await chats.findByRole('button', { name: guild.name }));
      await waitFor(() => {
        expect(readChat).toHaveBeenCalled();
      });
      joined = false;
      history.resolve(problem(404, 'GUILD_NOT_FOUND'));
    } else if (action === '重讀已加入清單') {
      await chats.findByRole('button', { name: guild.name });
      joined = false;
      await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
    } else {
      if (action === '解散公會')
        fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      await click(action);
      await click(action === '離開公會' ? '確認離開' : action);
    }
    await waitFor(() => {
      expect(joined).toBe(false);
      expect(client.isFetching()).toBe(0);
      expect(chats.queryByRole('button', { name: team.title })).toBeNull();
      expect(chats.getByRole('button', { name: other.title })).toBeTruthy();
    });
  },
);

async function startLeave(
  role: 'LEADER' | 'MEMBER',
  membership: components['schemas']['GuildMyGuildItem'] = {
    ...summary,
    my_role: role,
    joined_at: summary.created_at,
  },
) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const { state } = serveMember();
  const reply = pendingResponse();
  const leave = vi.fn(() => reply.promise);
  const empty = () => HttpResponse.json({ items: [], next_cursor: null });
  const mine = vi.fn(() =>
    HttpResponse.json({
      items: [membership],
      next_cursor: null,
    } satisfies components['schemas']['PageGuildMyGuildItem']),
  );
  server.use(
    http.get(base + '/guilds', empty),
    http.get(base + '/me/guilds', mine),
    http.get(base + path, () => HttpResponse.json({ ...guild, my_role: role })),
    http.get(base + roster, empty),
    http.get(base + path + '/join-requests', empty),
    http.delete(base + roster + '/me', leave),
  );
  const { client, router } = await openApp(roster);
  await screen.findByText('目前沒有成員。');
  await waitFor(() => {
    expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([membership]);
  });
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  await click('離開公會');
  await click('確認離開');
  await waitFor(() => {
    expect(leave).toHaveBeenCalledOnce();
    expect(client.isMutating()).toBe(1);
  });
  return { state, reply, client, router, socket, leave, mine };
}

async function startLeaveBeforeRejoin() {
  const membership = {
    ...summary,
    my_role: 'MEMBER',
    joined_at: '2026-12-20T08:00:00Z',
  } satisfies components['schemas']['GuildMyGuildItem'];
  const view = await startLeave(membership.my_role, membership);
  const { client, mine } = view;
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const key = ['guild', 'mine', member.account.id];
  async function refresh(joinedAt?: string) {
    mine.mockClear();
    if (joinedAt) {
      membership.joined_at = joinedAt;
      await act(() => client.invalidateQueries({ queryKey: key }));
    } else await reconnect();
    await waitFor(() => {
      expect(mine).toHaveBeenCalled();
      expect(client.getQueryData(key)).toEqual([membership]);
      expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject({
        my_role: 'MEMBER',
      });
      expect(client.isFetching()).toBe(0);
      expect(screen.getByText('目前沒有成員。')).toBeTruthy();
    });
  }
  return {
    ...view,
    resume: () => refresh(),
    rejoin: () => refresh('2026-12-21T08:00:00Z'),
  };
}

function Realtime() {
  useRealtimeConnection();
  return null;
}

async function standaloneRoster() {
  serveMember();
  const membership = { ...summary, my_role: 'MEMBER', joined_at: summary.created_at };
  const mine = vi
    .fn<() => Response>(() => HttpResponse.json({ items: [membership], next_cursor: null }))
    .mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
  server.use(
    http.get(base + '/me/guilds', mine),
    http.get(base + path, () => HttpResponse.json({ ...guild, my_role: 'MEMBER' })),
    http.get(base + roster, () => HttpResponse.json({ items: [], next_cursor: null })),
  );
  const client = createQueryClient();
  const onLeft = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <Realtime />
      <GuildRoster
        guildId={id}
        links={{
          intro: null,
          announcements: null,
          parties: null,
          calendar: null,
          members: null,
          settings: null,
        }}
        onGone={vi.fn()}
        onLeft={onLeft}
        onReturn={vi.fn()}
      />
    </QueryClientProvider>,
  );
  await click('重試');
  act(() => {
    FakeSocket.last.accept();
  });
  await screen.findByText('目前沒有成員。');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  await click('離開公會');
  expect(mine).toHaveBeenCalledTimes(2);
  expect(button('確認離開').disabled).toBe(false);
  return { mine, membership, client, onLeft };
}

it('聊天程式未掛載時，成員頁仍能自行確認會籍和重試', async () => {
  await standaloneRoster();
});

it.each([true, false])(
  '聊天程式未掛載時，切回前景仍須等同一次會籍才能恢復確認（%s）',
  async (same) => {
    const { membership } = await standaloneRoster();
    const pending = pendingResponse();
    const list = vi.fn(() => pending.promise);
    const members = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
    server.use(http.get(base + '/me/guilds', list), http.get(base + roster, members));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
      expect(screen.queryByRole('button', { name: '確認離開' })).toBeNull();
    });
    const updated = same ? membership : { ...membership, joined_at: summary.updated_at };
    pending.resolve(HttpResponse.json({ items: [updated], next_cursor: null }));
    await waitFor(() => {
      expect(members).toHaveBeenCalled();
      if (same) expect(button('確認離開').disabled).toBe(false);
      else expect(button('離開公會').disabled).toBe(false);
    });
    expect(!!screen.queryByRole('button', { name: '確認離開' })).toBe(same);
  },
);

it.each([
  { cause: '漏收推播', outcome: '成功' },
  { cause: '漏收推播', outcome: '已非成員' },
  { cause: '漏收推播', outcome: '中斷' },
  { cause: '收到撤銷', outcome: '成功' },
])('公會頁獨立掛載，$cause，舊離會回覆「$outcome」仍須等新清單確認', async ({ cause, outcome }) => {
  const { client, membership, onLeft } = await standaloneRoster();
  const reply = pendingResponse();
  const leave = vi.fn(() => reply.promise);
  server.use(http.delete(base + roster + '/me', leave));
  await click('確認離開');
  await waitFor(() => {
    expect(leave).toHaveBeenCalledOnce();
  });
  const pending = pendingResponse();
  const read = vi.fn(async () => (await pending.promise).clone());
  const detail = vi.fn(() => HttpResponse.json({ ...guild, my_role: 'MEMBER' }));
  server.use(http.get(base + '/me/guilds', read), http.get(base + path, detail));
  act(() => {
    if (cause === '漏收推播') {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    } else {
      FakeSocket.last.emit(
        'subscription.revoked',
        { rooms: ['guild:' + id] },
        'account:' + member.account.id,
      );
    }
  });
  try {
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(detail).toHaveBeenCalled();
      expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject({
        my_role: 'MEMBER',
      });
    });
    const count = read.mock.calls.length;
    reply.resolve(
      outcome === '中斷'
        ? HttpResponse.error()
        : outcome === '已非成員'
          ? problem(404, 'GUILD_MEMBER_NOT_FOUND')
          : new HttpResponse(null, { status: 204 }),
    );
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(1);
    expect(read).toHaveBeenCalledTimes(count);
    expect(onLeft).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  } finally {
    reply.resolve(new HttpResponse(null, { status: 204 }));
    pending.resolve(
      HttpResponse.json({
        items: [{ ...membership, joined_at: summary.updated_at }],
        next_cursor: null,
      }),
    );
  }
  await waitFor(() => {
    expect(button('離開公會').disabled).toBe(false);
  });
  expect(onLeft).not.toHaveBeenCalled();
  expect(leave).toHaveBeenCalledOnce();
});

it.each([true, false])(
  '公會頁獨立掛載，身分重試後等清單確認同次會籍才恢復設定草稿（%s）',
  async (same) => {
    serveMember();
    const membership = { ...summary, my_role: 'LEADER', joined_at: summary.created_at };
    const client = createQueryClient();
    server.use(
      http.get(base + '/me/guilds', () =>
        HttpResponse.json({ items: [membership], next_cursor: null }),
      ),
      http.get(base + path, () => HttpResponse.json(guild)),
    );
    render(
      <QueryClientProvider client={client}>
        <GuildHome
          guildId={id}
          page="settings"
          links={{
            intro: null,
            announcements: null,
            parties: null,
            calendar: null,
            members: null,
            settings: null,
          }}
          onGone={vi.fn()}
          onReturn={vi.fn()}
        />
      </QueryClientProvider>,
    );
    fireEvent.change(await screen.findByLabelText('公會名稱'), {
      target: { value: '舊會籍的變更' },
    });
    server.use(
      http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    await waitFor(() => {
      expect(screen.queryByDisplayValue('舊會籍的變更')).toBeNull();
    });
    const pending = pendingResponse();
    const list = vi.fn(async () => (await pending.promise).clone());
    server.use(http.get(base + '/me/guilds', list));
    try {
      await click('重試');
      await waitFor(() => {
        expect(list).toHaveBeenCalled();
        expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject(
          guild,
        );
      });
      expect(screen.queryByLabelText('公會名稱')).toBeNull();
    } finally {
      const current = same ? membership : { ...membership, joined_at: summary.updated_at };
      pending.resolve(HttpResponse.json({ items: [current], next_cursor: null }));
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(screen.getByLabelText<HTMLInputElement>('公會名稱').value).toBe(
        same ? '舊會籍的變更' : guild.name,
      );
    });
  },
);

it.each([
  '新詳情先抵達',
  '新詳情仍在讀取',
  '漏收推播',
  '先收到非成員詳情',
  '先收到非成員詳情且離會回覆中斷',
])('撤銷後%s，新清單抵達前收到上次的離會結果也不取消核對或導頁', async (order) => {
  const { reply, client, router, socket } = await startLeaveBeforeRejoin();
  const detail = pendingResponse();
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  const fetchDetail = vi.fn(async () => (await detail.promise).clone());
  const asMember = () => HttpResponse.json({ ...guild, my_role: 'MEMBER' });
  server.use(http.get(base + path, fetchDetail), http.get(base + '/me/guilds', read));
  act(() => {
    if (order === '漏收推播') socket.emit('system.resync');
    else
      socket.emit(
        'subscription.revoked',
        { rooms: ['guild:' + id] },
        'account:' + member.account.id,
      );
  });
  const joinedAt = '2026-12-23T09:00:00Z';
  try {
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(fetchDetail).toHaveBeenCalled();
      if (order !== '漏收推播')
        expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([]);
    });
    if (order !== '新詳情仍在讀取') {
      const previous = order.startsWith('先收到非成員詳情');
      detail.resolve(previous ? HttpResponse.json({ ...guild, my_role: null }) : asMember());
      await waitFor(() => {
        expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject({
          my_role: previous ? null : 'MEMBER',
        });
      });
      if (previous) server.use(http.get(base + path, asMember));
    }
    const reads = read.mock.calls.length;
    reply.resolve(
      order.endsWith('中斷') ? HttpResponse.error() : new HttpResponse(null, { status: 204 }),
    );
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(router.state.location.pathname).toBe(roster);
    expect(read).toHaveBeenCalledTimes(reads);
    expect(screen.queryByRole('dialog')).toBeNull();
  } finally {
    detail.resolve(asMember());
    list.resolve(
      HttpResponse.json({
        items: [{ ...summary, my_role: 'MEMBER', joined_at: joinedAt }],
        next_cursor: null,
      }),
    );
  }
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(button('離開公會').disabled).toBe(false);
    expect(router.state.location.pathname).toBe(roster);
  });
});

it.each(['設定', '成員', '列表'])(
  '未載入聊天的公會%s，角色更新後身分自動重試期間隱藏受限內容，會籍核對後才恢復',
  async (page) => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const { state } = serveMember();
    const client = createQueryClient();
    const mine = { ...summary, my_role: 'LEADER', joined_at: summary.created_at };
    const membership = () => HttpResponse.json({ items: [mine], next_cursor: null });
    const empty = () => HttpResponse.json({ items: [], next_cursor: null });
    const props = {
      guildId: id,
      links: {
        intro: null,
        announcements: null,
        parties: null,
        calendar: null,
        members: null,
        settings: null,
      },
      onGone: vi.fn(),
      onReturn: vi.fn(),
    };
    server.use(
      http.get(base + '/guilds', empty),
      http.get(base + '/me/guilds', membership),
      http.get(base + path, () => HttpResponse.json(guild)),
      http.get(base + roster, empty),
      http.get(base + path + '/join-requests', empty),
    );
    render(
      <QueryClientProvider client={client}>
        <Realtime />
        <IdentityProvider>
          {page === '列表' ? (
            <GuildDirectory onOpen={vi.fn()} onNoticeRead={vi.fn()} />
          ) : page === '成員' ? (
            <GuildRoster {...props} onLeft={vi.fn()} />
          ) : (
            <GuildHome {...props} page="settings" />
          )}
        </IdentityProvider>
      </QueryClientProvider>,
    );
    act(() => {
      FakeSocket.last.accept();
    });
    const loaded = () =>
      page === '列表'
        ? screen.findByRole('heading', { name: /已加入/ })
        : screen.findAllByText(guild.name);
    await loaded();
    if (page === '成員') {
      await click('離開公會');
      expect(button('確認離開').disabled).toBe(false);
    } else {
      if (page === '列表') await click('建立公會');
      fireEvent.change(await screen.findByLabelText('公會名稱'), {
        target: { value: '編輯中的文字' },
      });
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const retry = pendingResponse();
    const list = pendingResponse();
    const read = vi.fn(async () => (await retry.promise).clone());
    const reload = vi.fn(async () => (await list.promise).clone());
    server.use(
      http.get(base + '/me', () => problem(500, 'SYSTEM_INTERNAL_ERROR'), { once: true }),
      http.get(base + '/me', read),
      http.get(base + '/me/guilds', reload),
    );
    const hidden = () => {
      expect(screen.queryAllByText(guild.name)).toHaveLength(0);
      expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
      expect(screen.queryByDisplayValue('編輯中的文字')).toBeNull();
      expect(screen.queryByRole('button', { name: '確認離開' })).toBeNull();
      expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
      expect(props.onReturn).not.toHaveBeenCalled();
      expect(props.onGone).not.toHaveBeenCalled();
    };
    try {
      act(() => {
        FakeSocket.last.emit(
          'character.updated',
          { character_id: state.me.character?.id },
          'account:' + member.account.id,
        );
      });
      await act(() => vi.advanceTimersByTimeAsync(1500));
      expect(read).toHaveBeenCalled();
      hidden();
      retry.resolve(HttpResponse.json(state.me));
      await waitFor(() => {
        expect(reload).toHaveBeenCalled();
      });
      hidden();
    } finally {
      retry.resolve(HttpResponse.json(state.me));
      list.resolve(membership());
    }
    await loaded();
    if (page === '成員') await screen.findByRole('button', { name: '確認離開' });
    else await screen.findByDisplayValue('編輯中的文字');
    expect(props.onReturn).not.toHaveBeenCalled();
  },
);

it.each([false, true])(
  '聊天室未掛載，身分失敗讓清單重建時，只有未曾降職才保留刪除確認（曾降職 %s）',
  async (demoted) => {
    serveMember();
    const client = createQueryClient();
    const mine = ['guild', 'mine', member.account.id];
    const current = { ...summary, my_role: 'OFFICER', joined_at: summary.created_at };
    server.use(
      http.get(base + '/me/guilds', () =>
        HttpResponse.json({ items: [current], next_cursor: null }),
      ),
      http.get(base + path, () => HttpResponse.json({ ...guild, my_role: 'OFFICER' })),
      http.get(base + path + '/announcements', () =>
        HttpResponse.json({
          items: [
            {
              id: '01a23ecd-d6b0-7a12-8256-2496582960b2',
              guild_id: id,
              author_account_id: null,
              title: '遠征集合',
              body_html: '<p>山頂見</p>',
              pinned: true,
              created_at: summary.created_at,
              updated_at: summary.updated_at,
            },
          ],
          next_cursor: null,
        } satisfies components['schemas']['PageGuildAnnouncementResponse']),
      ),
    );
    render(
      <QueryClientProvider client={client}>
        <GuildHome
          guildId={id}
          page="announcements"
          links={{
            intro: null,
            announcements: null,
            parties: null,
            calendar: null,
            members: null,
            settings: null,
          }}
          onGone={vi.fn()}
          onReturn={vi.fn()}
        />
      </QueryClientProvider>,
    );
    await click('刪除');
    expect(await screen.findByRole('dialog', { name: '刪除公告' })).toBeTruthy();
    server.use(
      http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    await waitFor(() => {
      expect(client.getQueryState(mine)).toBeUndefined();
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    if (demoted) current.my_role = 'MEMBER';
    server.use(
      http.get(base + path, () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    await click('重試');
    await waitFor(() => {
      expect(client.getQueryData(mine)).toEqual([current]);
      expect(client.isFetching()).toBe(0);
    });
    current.my_role = 'OFFICER';
    await click('重試');
    await screen.findByText('山頂見');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(!!screen.queryByRole('dialog', { name: '刪除公告' })).toBe(!demoted);
  },
);

it('撤銷回覆空清單後，第二次清單先確認重新入會，不讓舊離會結果帶離成員頁', async () => {
  const { client, socket, router, reply } = await startLeaveBeforeRejoin();
  const detail = pendingResponse();
  const read = vi.fn(async () => (await detail.promise).clone());
  const mine = ['guild', 'mine', member.account.id];
  const info = ['guild', 'detail', id, member.account.id];
  const key = 'account:' + member.account.id;
  const empty = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
  server.use(http.get(base + path, read), http.get(base + '/me/guilds', empty));
  act(() => {
    socket.emit('subscription.revoked', { rooms: ['guild:' + id] }, key);
  });
  await waitFor(() => {
    expect(empty).toHaveBeenCalled();
    expect(read).toHaveBeenCalled();
    expect(client.isFetching({ queryKey: mine })).toBe(0);
    expect(client.getQueryData(mine)).toEqual([]);
  });
  detail.resolve(HttpResponse.json({ ...guild, my_role: null }));
  await waitFor(() => {
    expect(client.getQueryData(info)).toMatchObject({ my_role: null });
    expect(client.isFetching()).toBe(0);
    expect(router.state.location.pathname).toBe(roster);
  });
  const membership = { ...summary, my_role: 'MEMBER', joined_at: '2026-12-23T09:00:00Z' };
  const update = pendingResponse();
  const reread = vi.fn(async () => (await update.promise).clone());
  server.use(
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({ items: [membership], next_cursor: null }),
    ),
    http.get(base + path, reread),
  );
  try {
    act(() => {
      socket.emit(
        'guild.join_request.reviewed',
        { guild_id: id, request_id: 'accepted', status: 'ACCEPTED', reason: null },
        key,
      );
    });
    await waitFor(() => {
      expect(client.getQueryData(mine)).toEqual([membership]);
      expect(reread).toHaveBeenCalled();
      expect(router.state.location.pathname).toBe(roster);
    });
    reply.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(router.state.location.pathname).toBe(roster);
    });
  } finally {
    reply.resolve(new HttpResponse(null, { status: 204 }));
    update.resolve(HttpResponse.json({ ...guild, my_role: 'MEMBER' }));
  }
  await waitFor(() => {
    expect(button('離開公會').disabled).toBe(false);
    expect(router.state.location.pathname).toBe(roster);
  });
});

it('舊詳情先確認離會，新清單仍在讀取時不取消核對或提前跳頁', async () => {
  const { client, reply, router } = await startLeaveBeforeRejoin();
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  const detail = vi.fn<() => Response>(() => HttpResponse.json({ ...guild, my_role: 'MEMBER' }));
  detail.mockImplementationOnce(() => HttpResponse.json({ ...guild, my_role: null }));
  server.use(http.get(base + path, detail), http.get(base + '/me/guilds', read));
  try {
    act(() => {
      void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
    });
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    await act(() => client.invalidateQueries({ queryKey: ['guild', 'detail', id] }));
    reply.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(read).toHaveBeenCalledOnce();
    expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(1);
    expect(router.state.location.pathname).toBe(roster);
  } finally {
    reply.resolve(new HttpResponse(null, { status: 204 }));
    list.resolve(
      HttpResponse.json({
        items: [{ ...summary, my_role: 'MEMBER', joined_at: '2026-12-23T09:00:00Z' }],
        next_cursor: null,
      }),
    );
  }
  await waitFor(() => {
    expect(button('離開公會').disabled).toBe(false);
  });
  expect(router.state.location.pathname).toBe(roster);
});

it('離會結果不明時同一會籍重連仍可核對，重新入會後不能重送舊離會', async () => {
  const { reply, resume, rejoin, leave } = await startLeaveBeforeRejoin();
  reply.resolve(HttpResponse.error());
  await screen.findByRole('button', { name: '核對結果' });
  await resume();
  expect(button('核對結果').disabled).toBe(false);
  await rejoin();
  expect(screen.queryByRole('button', { name: '核對結果' })).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  await click('離開公會');
  expect(button('確認離開').disabled).toBe(false);
  expect(leave).toHaveBeenCalledOnce();
});

it('重新入會後才收到上次離會成功，仍留在成員名單且保留新會籍的聊天草稿', async () => {
  const { reply, client, router, rejoin } = await startLeaveBeforeRejoin();
  try {
    await rejoin();
    const chats = within(screen.getByRole('complementary', { name: '社群' }));
    fireEvent.click(await chats.findByRole('button', { name: guild.name }));
    await chats.findByRole('textbox', { name: '傳訊息到公會' });
    type('重新加入後的草稿');
    expect(input().value).toBe('重新加入後的草稿');
  } finally {
    reply.resolve(new HttpResponse(null, { status: 204 }));
  }
  await waitFor(() => {
    expect(client.isMutating()).toBe(0);
    expect(client.isFetching()).toBe(0);
    expect(router.state.status).toBe('idle');
  });
  expect({
    path: router.state.location.pathname,
    draft: screen.queryByRole<HTMLInputElement>('textbox', { name: '傳訊息到公會' })?.value,
  }).toEqual({ path: roster, draft: '重新加入後的草稿' });
  expect(button('離開公會').disabled).toBe(false);
});

it.each([
  ['guild.member_left', '已離會', '成功'],
  ['subscription.revoked', '已離會', '成功'],
  ['subscription.revoked', '已解散', '成功'],
  ['guild.disbanded', '已解散', '成功'],
  ['guild.member_left', '已離會', '失敗'],
  ['subscription.revoked', '已離會', '結果不明'],
  ['guild.disbanded', '已解散', '結果不明'],
] as const)(
  '主動離會先收到 %s，確認%s後立即收起資料，離會%s再決定導向',
  async (event, status, outcome) => {
    const { reply, client, router, socket } = await startLeave('LEADER');
    const room = 'guild:' + id;
    const gone = status === '已解散';
    const detail = vi.fn(() =>
      gone ? problem(404, 'GUILD_NOT_FOUND') : HttpResponse.json({ ...guild, my_role: null }),
    );
    server.use(http.get(base + path, detail));
    const success = outcome === '成功';
    try {
      expect(socket.rooms('subscribe')).toContain(room);
      expect(socket.rooms('subscribe')).toContain(room + ':officers');
      act(() => {
        if (event === 'subscription.revoked')
          socket.emit(event, { rooms: [room] }, 'account:' + member.account.id);
        else if (event === 'guild.disbanded') socket.emit(event, { guild_id: id }, room);
        else socket.emit(event, { guild_id: id, account_id: member.account.id }, room);
      });
      await waitFor(() => {
        if (event !== 'guild.disbanded') expect(detail).toHaveBeenCalled();
        expect(client.isFetching()).toBe(0);
        expect(socket.rooms('unsubscribe')).toContain(room + ':officers');
        if (event !== 'subscription.revoked') expect(socket.rooms('unsubscribe')).toContain(room);
        expect(screen.queryByRole('heading', { name: '入會審核' })).toBeNull();
        expect(screen.queryByRole('heading', { name: '成員名單' })).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(router.state.location.pathname).toBe(roster);
      expect(screen.getByText('處理中…')).toBeTruthy();
    } finally {
      reply.resolve(
        success
          ? new HttpResponse(null, { status: 204 })
          : outcome === '失敗'
            ? problem(404, 'GUILD_MEMBER_NOT_FOUND')
            : HttpResponse.error(),
      );
    }
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(router.state.location.pathname).toBe(success || gone ? '/guilds' : path);
    });
    if (success || gone) {
      await screen.findByRole('heading', { name: '公會' });
      expect(!!screen.queryByText('這個公會已解散或不存在。')).toBe(!success);
    } else await screen.findByRole('heading', { name: '公會首頁' });
  },
);

it('離會結果不明且仍在公會時可以核對，之後被移除立即回到公開首頁', async () => {
  const { reply, router, socket } = await startLeave('MEMBER');
  reply.resolve(HttpResponse.error());
  await waitFor(() => {
    expect(button('核對結果').disabled).toBe(false);
  });
  expect(router.state.location.pathname).toBe(roster);
  server.use(http.get(base + path, () => HttpResponse.json({ ...guild, my_role: null })));
  act(() => {
    socket.emit(
      'guild.member_left',
      { guild_id: id, account_id: member.account.id },
      'guild:' + id,
    );
  });
  await screen.findByRole('heading', { name: '公會首頁' });
  expect(router.state.location.pathname).toBe(path);
});

it.each(['留在原頁', '前往公會首頁', '換成另一位會員'])(
  '等待離會回應時%s，只有原會員仍在原頁才前往公會列表',
  async (stage) => {
    const { state, reply, client, router } = await startLeave('MEMBER');
    let expected = '/guilds';
    if (stage === '前往公會首頁') {
      expected = path;
      await act(() => router.navigate({ to: '/guilds/$guildId', params: { guildId: id } }));
      await screen.findByRole('heading', { name: '公會首頁' });
    } else if (stage === '換成另一位會員') {
      expected = roster;
      state.me = {
        ...state.me,
        account: { ...state.me.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b5' },
      };
      await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(button('離開公會').disabled).toBe(false);
      });
    }
    reply.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(client.isFetching()).toBe(0);
      expect(router.state.location.pathname).toBe(expected);
    });
  },
);
