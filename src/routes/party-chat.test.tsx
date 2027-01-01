import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publicRooms, server } from '../mocks/server';
import { advance, button, dialog, openApp, setWidth } from '../mocks/app';
import {
  accept,
  input,
  LIMITED,
  log,
  receive,
  reconnect,
  reply,
  rows,
  send,
  type,
} from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import {
  base,
  limited,
  member,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { said } from '../features/messaging/fixtures';
import type { ChatMessage } from '../features/messaging/rules';
import { jobs, party, room, seated, serveParty, slot } from '../features/party/fixtures';
import { restartQueries } from '../shared/api';
import { emitSessionEvent } from '../shared/api/session-events';
import './-community';

const taggedMe = { mention: { id: roles.hoshino.id, name: '星野凜' } };
const raid = room(2, '炎魔兩場・入口集合');
const dragon = room(3, '龍王首推，會帶流程');
const place = ({ id }: { id: string }) => `party:${id}:chat`;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    // 臺灣時間 2026-12-24 20:50。
    now: new Date('2026-12-24T12:50:00Z'),
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
  server.use(
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [{ id: 0, name: '初心者' }, ...jobs], next_cursor: null }),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  setWidth(1024);
});

type Room = typeof raid;
type Party = ReturnType<typeof party>;

/** 帳號在隊的房間與各房的聊天紀錄，之後改變 state 就是後端的內容改變。 */
function serveParties(parties: Room[], messages: Record<string, ChatMessage[]> = {}) {
  const state = { parties, messages };
  const readMine = vi.fn();
  const read = vi.fn<(id: string) => void>();
  server.use(
    http.get(base + '/parties', ({ request }) => {
      if (!new URL(request.url).searchParams.has('mine')) return undefined;
      readMine();
      return HttpResponse.json({ items: state.parties, next_cursor: null });
    }),
    http.get(base + '/parties/:id/messages', ({ params }) => {
      const id = String(params.id);
      read(id);
      return HttpResponse.json({ items: state.messages[id] ?? [], next_cursor: null });
    }),
  );
  return { state, read, readMine };
}

/** 開啟網站並連上即時連線。 */
async function open(path = '/') {
  const app = await openApp(path);
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: '登入中' })).toBeNull();
  });
  act(() => {
    FakeSocket.last.accept();
  });
  return app;
}

function content(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden]').forEach((decoration) => {
    decoration.remove();
  });
  return copy.textContent;
}

const chatList = () => screen.queryByRole('list', { name: '聊天室' });
/** 聊天室清單的文字，包含未讀數。沒有清單時為 null。 */
function entries() {
  const list = chatList();
  return list && within(list).getAllByRole('button').map(content);
}
async function listed(...expected: string[]) {
  await waitFor(() => {
    expect(entries()).toEqual(expected);
  });
}
function choose(name: string | RegExp) {
  const list = chatList();
  if (!list) throw new Error('沒有聊天室清單');
  fireEvent.click(within(list).getByRole('button', { name }));
}
/** 清單是否在右欄。 */
const inPanel = () => screen.getByRole('complementary', { name: '社群' }).contains(chatList());
/** 右欄正在顯示的聊天室。 */
const title = () =>
  within(screen.getByRole('complementary', { name: '社群' })).getByRole('heading', { level: 2 })
    .textContent;

function revoke(data: object) {
  act(() => {
    FakeSocket.last.emit('subscription.revoked', data);
  });
}

/** 炎魔兩場的房間頁。seat 是坐在第 5 席的角色。 */
function servePage(viewer: Partial<Party['viewer']>, seat = slot(5), last = slot(6)) {
  const initial = party(2, { title: raid.title }, [seat, last]);
  return serveParty(
    { ...initial, viewer: { ...initial.viewer, ...viewer } },
    { characters: [roles.hoshino, roles.aoi] },
  );
}
const seat = slot(5, { member: seated(roles.hoshino) });

describe('聊天室清單', () => {
  it.each([
    ['原公會房在前', 404],
    ['其他房在前', 404],
    ['原公會房在前', 429],
    ['其他房在前', 429],
  ] as const)(
    '失權後首份在隊清單晚到，%s、隊聊預備回 %i 也不短暫顯示原公會房',
    async (order, status) => {
      const guild = '01a23ecd-d6b0-7a12-8256-2496582960b1';
      const old = room(4, '原公會房', { scope: 'GUILD', guild_id: guild });
      const first = pendingResponse();
      const detail = pendingResponse();
      const history = pendingResponse();
      const mine = vi.fn(() => HttpResponse.json({ items: [dragon], next_cursor: null }));
      const chat = vi.fn(() => history.promise);
      const memberships = vi.fn(() => limited());
      server.use(
        http.get(base + '/guilds', () => HttpResponse.json({ items: [], next_cursor: null })),
        http.get(base + '/me/guilds', () => memberships()),
        http.get(base + '/guilds/' + guild, () => detail.promise),
        http.get(base + '/parties', ({ request }) => {
          if (!new URL(request.url).searchParams.has('mine')) return undefined;
          const current = mine();
          return mine.mock.calls.length === 1 ? first.promise : current;
        }),
        http.get(base + '/parties/' + old.id + '/messages', () => chat()),
        http.get(base + '/parties/' + dragon.id + '/messages', () =>
          HttpResponse.json({ items: [], next_cursor: null }),
        ),
      );
      const { client } = await open('/guilds/' + guild);
      await waitFor(() => {
        expect(mine).toHaveBeenCalledOnce();
        expect(memberships).toHaveBeenCalledOnce();
      });
      detail.resolve(problem(404, 'GUILD_NOT_FOUND'));
      await waitFor(() => {
        expect(client.getQueriesData({ queryKey: ['guild', 'detail', guild] })).toHaveLength(1);
        expect(client.isFetching({ queryKey: ['guild', 'detail', guild] })).toBe(0);
      });
      const items = order === '原公會房在前' ? [old, dragon] : [dragon, old];
      first.resolve(HttpResponse.json({ items, next_cursor: null }));
      await waitFor(() => {
        expect(entries()).toContain(dragon.title);
      });
      const beforeHistory = entries();
      history.resolve(status === 429 ? limited() : problem(404, 'PARTY_NOT_FOUND'));
      await advance(300);
      expect(beforeHistory).not.toContain(old.title);
      expect(entries()).not.toContain(old.title);
      expect(entries()).toContain(dragon.title);
      expect(chat).not.toHaveBeenCalled();
      expect(mine).toHaveBeenCalledTimes(2);
      expect(memberships).toHaveBeenCalledOnce();
    },
  );

  it.each(['找不到', '已關閉'])('關房後核對%s且在隊清單被限流，只撤下該房隊聊', async (result) => {
    const hidden = room(2, '舊隱藏房名', { status: 'HIDDEN' });
    const page = servePage(
      { is_member: true, is_manager: true },
      slot(5, { member: seated(roles.hoshino, { role: 'LEADER' }) }),
    );
    page.state.party = {
      ...page.state.party,
      title: hidden.title,
      status: 'HIDDEN',
      hidden_reason: 'MANUAL',
    };
    serveParties([hidden, dragon], { [hidden.id]: [said(1, '關房前載入的訊息')] });
    const { router } = await open('/parties/' + hidden.id);
    await waitFor(() => {
      expect(entries()).toContain(hidden.title);
      expect(entries()).toContain(dragon.title);
    });
    choose(hidden.title);
    await waitFor(() => {
      expect(log().textContent).toContain('關房前載入的訊息');
    });
    const reread = vi.fn(() => limited());
    const check = vi.fn(() =>
      result === '找不到'
        ? problem(404, 'PARTY_NOT_FOUND')
        : HttpResponse.json({ ...page.state.party, status: 'CLOSED' }),
    );
    page.close.mockImplementationOnce(() => {
      server.use(
        http.get(base + '/parties', ({ request }) =>
          new URL(request.url).searchParams.has('mine') ? reread() : undefined,
        ),
      );
      page.read.mockImplementation(check);
      return problem(404, 'PARTY_NOT_FOUND');
    });
    fireEvent.click(button('關閉房間'));
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '關閉房間' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
      expect(reread).toHaveBeenCalled();
    });
    await advance(300);
    expect(entries()).toContain(dragon.title);
    expect(entries()).not.toContain(hidden.title);
    expect(screen.queryByText('關房前載入的訊息')).toBeNull();
    expect(check).toHaveBeenCalledOnce();
    expect(reread).toHaveBeenCalledOnce();
  });

  it('撤銷公會資格不會移除公開和別會的隊聊或丟掉草稿', async () => {
    const guild = '01a23ecd-4444-7000-8000-000000000001';
    const other = room(3, '別會龍王團', { scope: 'GUILD', guild_id: dragon.id });
    const team = room(4, '已退公會的隊伍', { scope: 'GUILD', guild_id: guild });
    serveParties([raid, other, team]);
    await open();
    await waitFor(() => {
      expect(entries()).toContain(team.title);
    });
    choose(raid.title);
    await waitFor(() => {
      expect(button('送出').disabled).toBe(false);
    });
    type('公開房的草稿');
    choose(other.title);
    await waitFor(() => {
      expect(button('送出').disabled).toBe(false);
    });
    type('另一公會的草稿');
    const gate = pendingResponse();
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine') ? gate.promise : undefined,
      ),
    );
    revoke({ rooms: ['guild:' + guild] });
    await waitFor(() => {
      expect(entries() ?? []).not.toContain(team.title);
    });
    expect(input().value).toBe('另一公會的草稿');
    choose(raid.title);
    expect(input().value).toBe('公開房的草稿');
    gate.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
  });

  it('撤銷公會資格時即使在隊清單重讀失敗也收起該會的房間', async () => {
    const guild = '01a23ecd-d6b0-7a12-8256-2496582960b1';
    const team = room(2, '會內炎魔房', { scope: 'GUILD', guild_id: guild });
    serveParties([team]);
    await open();
    await waitFor(() => {
      expect(entries()).toContain(team.title);
    });
    const read = vi.fn();
    server.use(
      http.get(base + '/parties', ({ request }) => {
        if (!new URL(request.url).searchParams.has('mine')) return undefined;
        read();
        return problem(403, 'ACCESS_FORBIDDEN');
      }),
    );
    revoke({ rooms: ['guild:' + guild] });
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    expect(entries() ?? []).not.toContain(team.title);
    expect(screen.queryByText(team.title)).toBeNull();
  });

  it('背景核對身分失敗時隱藏隊聊，身分恢復才可查看', async () => {
    serveParties([raid]);
    const { client } = await open();
    await waitFor(() => {
      expect(entries()).toContain(raid.title);
    });
    const queryKey = ['identity', 'me'];
    server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
    await act(() => client.invalidateQueries({ queryKey }));
    expect(client.getQueryData(queryKey)).toBeTruthy();
    await waitFor(() => {
      expect(entries() ?? []).not.toContain(raid.title);
    });
    await listed('大廳聊天');
    serveMember();
    await act(() => client.invalidateQueries({ queryKey }));
    await waitFor(() => {
      expect(entries()).toContain(raid.title);
    });
  });

  it('背景身分重驗失敗時丟棄延遲的隊聊歷史和推播，同帳號恢復後重讀', async () => {
    serveParties([raid], { [raid.id]: [said(1, '先前已確認的訊息')] });
    const { client } = await open();
    await listed('大廳聊天', raid.title);
    choose(raid.title);
    await screen.findByText('先前已確認的訊息');
    const gate = pendingResponse();
    const fresh = pendingResponse();
    const read = vi
      .fn(async () => (await fresh.promise).clone())
      .mockImplementationOnce(() => gate.promise);
    server.use(http.get(base + '/parties/' + raid.id + '/messages', () => read()));
    const pending = client.invalidateQueries({ queryKey: ['messaging', 'chat', place(raid)] });
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    const queryKey = ['identity', 'me'];
    server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
    await act(() => client.invalidateQueries({ queryKey }));
    await listed('大廳聊天');
    receive(said(3, '未核對的推播'), place(raid));
    gate.resolve(HttpResponse.json({ items: [said(2, '未核對的歷史')], next_cursor: null }));
    await act(() => pending);
    serveMember();
    await act(() => client.invalidateQueries({ queryKey }));
    try {
      await waitFor(() => {
        expect(title()).toBe(raid.title);
        expect(read).toHaveBeenCalledTimes(2);
      });
      expect(log().textContent).not.toContain('未核對');
    } finally {
      fresh.resolve(HttpResponse.json({ items: [said(4, '恢復後的新訊息')], next_cursor: null }));
    }
    await screen.findByText('恢復後的新訊息');
    receive(said(5, '恢復後的推播'), place(raid));
    await screen.findByText('恢復後的推播');
    expect(log().textContent).not.toContain('未核對');
  });

  it('身分重驗期間收到會籍撤銷，恢復原帳號後保留公開隊聊，撤下原會籍隊聊', async () => {
    const guild = '01a23ecd-d6b0-7a12-8256-2496582960b1';
    const team = room(4, '已撤銷的會內房', { scope: 'GUILD', guild_id: guild });
    serveParties([team, raid]);
    await open();
    await waitFor(() => {
      expect(entries()).toContain(team.title);
    });
    const { promise, resolve } = pendingResponse();
    const same: unknown = await (await fetch(base + '/me')).json();
    server.use(
      http.get(base + '/me', () => promise),
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine')
          ? problem(403, 'ACCESS_FORBIDDEN')
          : undefined,
      ),
    );
    act(() => {
      emitSessionEvent('changed');
    });
    await listed('大廳聊天');
    act(() => {
      FakeSocket.last.accept();
    });
    revoke({ rooms: ['guild:' + guild] });
    resolve(HttpResponse.json(same as object));
    await waitFor(() => {
      expect(entries()).toContain(raid.title);
    });
    expect(entries()).not.toContain(team.title);
  });

  it('沒有加入隊伍時，桌機的清單只有大廳聊天，手機不顯示清單', async () => {
    const { readMine } = serveParties([]);
    await open();
    await waitFor(() => {
      expect(readMine).toHaveBeenCalledOnce();
    });
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    expect(entries()).toEqual(['大廳聊天']);
    expect(inPanel()).toBe(true);
    expect(screen.getByText('聊天室')).toBeTruthy();
    setWidth(390);
    expect(chatList()).toBeNull();
    expect(screen.queryByText('聊天室')).toBeNull();
  });

  it('未登入時不讀取自己的隊伍', async () => {
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    const { readMine } = serveParties([raid]);
    await open();
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    await advance(1000);
    expect(readMine).not.toHaveBeenCalled();
    expect(entries()).toEqual(['大廳聊天']);
    setWidth(390);
    expect(chatList()).toBeNull();
  });

  it('在隊時顯示在右欄，已關閉的房間不列出，切換後顯示該隊的訊息', async () => {
    serveParties([raid, { ...dragon, status: 'CLOSED' } as unknown as Room], {
      [raid.id]: [said(1, '<b>我到入口了</b>')],
    });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    expect(inPanel()).toBe(true);
    expect(button('大廳聊天').getAttribute('aria-current')).toBe('true');
    choose(/炎魔兩場/);
    expect(title()).toBe('炎魔兩場・入口集合');
    expect(button(/炎魔兩場/).getAttribute('aria-current')).toBe('true');
    expect(button('大廳聊天').getAttribute('aria-current')).toBeNull();
    // 隊伍聊天不顯示等級與職業。
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '白桃氣泡｜20:46｜<b>我到入口了</b>']);
    });
    choose('大廳聊天');
    expect(title()).toBe('大廳聊天');
    expect(screen.getByRole('textbox', { name: '傳訊息到大廳' })).toBeTruthy();
  });

  it('進入房間頁時自動切到已入隊的那支隊伍，離開後仍停在該隊的聊天', async () => {
    serveParties([dragon, raid]);
    servePage({ is_member: true }, seat);
    await open('/parties/' + raid.id);
    await listed('大廳聊天', '龍王首推，會帶流程', '炎魔兩場・入口集合');
    expect(inPanel()).toBe(true);
    expect(title()).toBe('炎魔兩場・入口集合');
    choose('大廳聊天');
    expect(title()).toBe('大廳聊天');
    choose(/炎魔兩場/);
    type('等等集合');
    fireEvent.click(await screen.findByRole('button', { name: '回到大廳' }));
    await screen.findByRole('heading', { name: '所有房間' });
    expect(inPanel()).toBe(true);
    expect(title()).toBe('炎魔兩場・入口集合');
    expect(input().value).toBe('等等集合');
  });

  it('看房時維持大廳聊天，入隊後自動切換，離隊後移除並回到大廳聊天', async () => {
    const { state, read } = serveParties([]);
    const page = servePage({ is_visitor: true });
    server.use(
      http.get(base + '/parties', ({ request }) => {
        state.parties = page.state.party.viewer.is_member ? [raid] : [];
        return new URL(request.url).searchParams.has('mine')
          ? HttpResponse.json({ items: state.parties, next_cursor: null })
          : undefined;
      }),
    );
    await open('/parties/' + raid.id);
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    const join = await screen.findByRole('button', { name: '加入隊伍，第 5 席' });
    await advance(1000);
    expect(entries()).toEqual(['大廳聊天']);
    expect(read).not.toHaveBeenCalled();
    expect(FakeSocket.last.partyRooms).not.toContain(place(raid));
    fireEvent.click(join);
    await listed('大廳聊天', '炎魔兩場・入口集合');
    expect(title()).toBe('炎魔兩場・入口集合');
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    await listed('大廳聊天');
    expect(title()).toBe('大廳聊天');
    expect(FakeSocket.last.rooms('unsubscribe')).toContain(place(raid));
  });

  it.each([
    ['加入隊伍', '/parties/' + raid.id, '加入隊伍，第 5 席'],
    ['快速加入', '/', '快速加入'],
  ])('第一次讀取還沒完成就以「%s」入隊時，不沿用入隊前的名單', async (_, path, name) => {
    const { state } = servePage({ is_visitor: true });
    const { promise, resolve } = pendingResponse();
    const reading = vi.fn();
    server.use(
      publicRooms(() => HttpResponse.json({ items: [raid], next_cursor: null })),
      http.get(base + '/parties', ({ request }) => {
        if (!new URL(request.url).searchParams.has('mine')) return undefined;
        reading();
        const items = state.party.viewer.is_member ? [raid] : [];
        return reading.mock.calls.length === 1
          ? promise
          : HttpResponse.json({ items, next_cursor: null });
      }),
      http.post(base + '/parties/quick-join', () => {
        state.party = party(
          2,
          { title: raid.title, viewer: { ...state.party.viewer, is_member: true } },
          [seat, slot(6)],
        );
        return HttpResponse.json({ party_id: raid.id, slot_id: seat.id });
      }),
    );
    await open(path);
    fireEvent.click(await screen.findByRole('button', { name }));
    await screen.findByRole('button', { name: '離開隊伍' });
    resolve(HttpResponse.json({ items: [], next_cursor: null }));
    await listed('大廳聊天', '炎魔兩場・入口集合');
  });

  /** 之後重讀在隊的房間都失敗。 */
  function failMine() {
    const failed = vi.fn();
    server.use(
      http.get(base + '/parties', ({ request }) => {
        if (!new URL(request.url).searchParams.has('mine')) return undefined;
        failed();
        return problem(400, 'REQUEST_VALIDATION_FAILED');
      }),
    );
    return failed;
  }
  async function leave(everyone = false) {
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    if (everyone) fireEvent.click(dialog('離開隊伍').getByRole('radio', { name: '全部角色' }));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '離開隊伍' })).toBeNull();
    });
  }

  it('離隊後重讀失敗時先移除該隊，讀到還有其他角色在隊才重新出現', async () => {
    serveParties([raid, dragon]);
    servePage({ is_member: true }, seat, slot(6, { member: seated(roles.aoi) }));
    await open('/parties/' + raid.id);
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    const failed = failMine();
    await leave();
    await listed('大廳聊天', '龍王首推，會帶流程');
    expect(failed).toHaveBeenCalled();
    expect(title()).toBe('大廳聊天');
    serveParties([raid, dragon]);
    act(() => {
      FakeSocket.last.emit('system.resync');
    });
    // 重新同步後，最多隨機延後 5 秒才重讀。
    await advance(5000);
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    expect(title()).toBe('炎魔兩場・入口集合');
  });

  it('所有角色一次離隊後，重讀失敗時仍移除該隊', async () => {
    serveParties([raid, dragon]);
    servePage({ is_member: true }, seat, slot(6, { member: seated(roles.aoi) }));
    await open('/parties/' + raid.id);
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    const failed = failMine();
    await leave(true);
    await listed('大廳聊天', '龍王首推，會帶流程');
    expect(failed).toHaveBeenCalled();
  });

  it('申請被核准後，不論在哪一頁都出現該隊', async () => {
    const { state } = serveParties([]);
    await open();
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    await advance(3000);
    state.parties = [raid];
    act(() => {
      FakeSocket.last.emit(
        'notification.created',
        {
          notification_id: '1',
          type: 'party.application_accepted',
          data: { party_id: raid.id },
          actor: null,
          created_at: '2026-12-24T12:50:00Z',
        },
        'account:1',
      );
    });
    await listed('大廳聊天', '炎魔兩場・入口集合');
    expect(title()).toBe('大廳聊天');
  });

  it('隊伍改名後更新名稱，舊版本與其他房間的變動不重讀', async () => {
    const { state, readMine } = serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    await advance(3000);
    const before = readMine.mock.calls.length;
    const changed = (party_id: string, revision: number) => {
      act(() => {
        FakeSocket.last.emit('parties.changed', { party_id, revision }, 'parties:public');
      });
    };
    changed(raid.id, raid.revision);
    changed(dragon.id, 99);
    await advance(3000);
    expect(readMine).toHaveBeenCalledTimes(before);
    state.parties = [{ ...raid, title: '炎魔第三場', revision: raid.revision + 1 }];
    changed(raid.id, raid.revision + 1);
    await listed('大廳聊天', '炎魔第三場');
  });
});

describe('未讀數', () => {
  it('不在看的隊伍收到訊息時計數，自己說的不算，打開後歸零', async () => {
    serveParties([raid, dragon], { [raid.id]: [said(1, '舊訊息')] });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    // 不論在哪一頁都訂閱自己隊伍的聊天。
    await waitFor(() => {
      expect(FakeSocket.last.partyRooms).toEqual(
        expect.arrayContaining([place(raid), place(dragon)]),
      );
    });
    receive(said(2, '到入口了'), place(raid));
    receive(said(3, '到了嗎'), place(raid));
    receive(said(3, '到了嗎'), place(raid));
    receive(said(4, '我到了', { sender: roles.aoi }), place(raid));
    receive(said(5, '還缺主教'), place(dragon));
    receive(said(6, '大廳的訊息'));
    await listed('大廳聊天', '炎魔兩場・入口集合，2 則未讀', '龍王首推，會帶流程，1 則未讀');
    choose(/炎魔兩場/);
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程，1 則未讀');
    expect(rows()).toHaveLength(5);
    // 正在看時直接顯示，不計數。
    receive(said(7, '出發'), place(raid));
    await waitFor(() => {
      expect(rows().at(-1)).toContain('出發');
    });
    expect(entries()?.[1]).toBe('炎魔兩場・入口集合');
    choose('大廳聊天');
    receive(said(8, '等我'), place(raid));
    await listed('大廳聊天', '炎魔兩場・入口集合，1 則未讀', '龍王首推，會帶流程，1 則未讀');
  });

  it('訊息抵達的順序顛倒時，看過的不計入未讀', async () => {
    serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    choose(/炎魔兩場/);
    receive(said(3, '後說的'), place(raid));
    receive(said(2, '先說的'), place(raid));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    choose('大廳聊天');
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    expect(entries()).toEqual(['大廳聊天', '炎魔兩場・入口集合']);
  });

  it('超過 99 則時顯示 99+', async () => {
    serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    await screen.findByRole('log');
    act(() => {
      for (let id = 1; id <= 100; id++)
        FakeSocket.last.emit('chat.message_created', said(id, '嗨'), place(raid));
    });
    await listed('大廳聊天', '炎魔兩場・入口集合，100 則未讀');
    expect(within(button(/炎魔兩場/)).getByText('99+')).toBeTruthy();
  });

  it('被 tag 時另外顯示則數，大廳也算，打開後歸零。別人被 tag 與自己 tag 自己的角色不算', async () => {
    serveParties([raid, dragon]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    // 正在看大廳時不計。
    receive(said(1, '@星野凜 在嗎', taggedMe));
    await waitFor(() => {
      expect(rows().at(-1)).toContain('@星野凜 在嗎');
    });
    choose(/炎魔兩場/);
    receive(said(2, '@星野凜 龍王打完要一起嗎', taggedMe));
    receive(said(3, '大廳的訊息'));
    receive(said(4, '@Kuro 出發了', { mention: { id: said(1, '').sender.id, name: 'Kuro' } }));
    receive(said(5, '@星野凜 到了嗎', taggedMe), place(dragon));
    receive(said(6, '還缺主教'), place(dragon));
    receive(said(7, '@星野凜 換你', { ...taggedMe, sender: roles.aoi }), place(dragon));
    await listed(
      '大廳聊天，1 則 tag 你的訊息',
      '炎魔兩場・入口集合',
      '龍王首推，會帶流程，1 則 tag 你的訊息，2 則未讀',
    );
    choose(/大廳聊天/);
    await listed(
      '大廳聊天',
      '炎魔兩場・入口集合',
      '龍王首推，會帶流程，1 則 tag 你的訊息，2 則未讀',
    );
    choose(/龍王首推/);
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
  });

  it.each(['重新連線', '重新同步'])('%s後仍在隊，重新訂閱並收到新訊息', async (event) => {
    serveParties([raid], { [raid.id]: [said(1, '一')] });
    await open();
    await listed('大廳聊天', raid.title);
    await advance(3000);
    const name = place(raid);
    expect(FakeSocket.last.partyRooms).toContain(name);
    FakeSocket.last.sent.length = 0;
    if (event === '重新連線') await reconnect();
    else
      act(() => {
        FakeSocket.last.emit('system.resync', {});
      });
    await advance(6000);
    expect(FakeSocket.last.partyRooms.filter((id) => id === name)).toEqual([name]);
    receive(said(2, '重新連線後的新訊息'), name);
    await listed('大廳聊天', raid.title + '，1 則未讀');
    choose(/炎魔兩場/);
    await screen.findByText('重新連線後的新訊息');
  });

  it('斷線期間的訊息在重連補讀後計入', async () => {
    const { state } = serveParties([raid], { [raid.id]: [said(1, '一')] });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    await advance(3000);
    state.messages = { [raid.id]: [said(1, '一'), said(2, '二'), said(3, '三')] };
    await reconnect();
    await advance(5000);
    await listed('大廳聊天', '炎魔兩場・入口集合，2 則未讀');
  });

  it('手機還沒開啟聊天就訂閱並顯示總數，有人 tag 時改為顯示 tag 的則數', async () => {
    setWidth(390);
    serveParties([raid, dragon]);
    await open();
    await waitFor(() => {
      expect(FakeSocket.last.sent.map(({ room }) => room)).toEqual(
        expect.arrayContaining(['lobby', place(raid), place(dragon)]),
      );
    });
    await advance(1000);
    receive(said(1, '到入口了'), place(raid));
    receive(said(2, '還缺主教'), place(dragon));
    receive(said(3, '有人嗎'), place(dragon));
    const tab = () => within(screen.getByRole('navigation', { name: '主要導覽' }));
    await waitFor(() => {
      expect(content(tab().getByRole('button', { name: /聊天/ }))).toBe('3 則未讀聊天');
    });
    receive(said(5, '大廳的訊息'));
    receive(said(6, '@星野凜 要一起嗎', taggedMe));
    await waitFor(() => {
      expect(content(tab().getByRole('button', { name: /聊天/ }))).toBe('1 則 tag 你的訊息聊天');
    });
    fireEvent.click(tab().getByRole('button', { name: /聊天/ }));
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    // 打開大廳後 tag 的則數歸零，改回未讀總數。
    await waitFor(() => {
      expect(content(tab().getByRole('button', { name: /聊天/ }))).toBe('3 則未讀聊天');
    });
    expect(inPanel()).toBe(true);
    expect(entries()).toEqual([
      '大廳',
      '炎魔兩場・入口集合，1 則未讀',
      '龍王首推，會帶流程，2 則未讀',
    ]);
    choose(/龍王首推/);
    await waitFor(() => {
      expect(content(tab().getByRole('button', { name: /聊天/ }))).toBe('1 則未讀聊天');
    });
    // 切回房間後看不到聊天，新的訊息要計入。
    fireEvent.click(tab().getByRole('button', { name: '房間' }));
    receive(said(4, '出發'), place(dragon));
    await waitFor(() => {
      expect(content(tab().getByRole('button', { name: /聊天/ }))).toBe('2 則未讀聊天');
    });
  });

  it('手機的「聊天」合計大廳與隊伍的 tag 則數', async () => {
    setWidth(390);
    serveParties([raid]);
    await open();
    await waitFor(() => {
      expect(FakeSocket.last.sent.map(({ room }) => room)).toEqual(
        expect.arrayContaining(['lobby', place(raid)]),
      );
    });
    await advance(1000);
    receive(said(1, '到入口了'), place(raid));
    receive(said(2, '還缺主教'), place(raid));
    receive(said(3, '有人嗎'), place(raid));
    receive(said(4, '@星野凜 換你了', taggedMe), place(raid));
    receive(said(5, '@星野凜 要一起嗎', taggedMe));
    const tab = () => within(screen.getByRole('navigation', { name: '主要導覽' }));
    await waitFor(() => {
      expect(content(tab().getByRole('button', { name: /聊天/ }))).toBe('2 則 tag 你的訊息聊天');
    });
  });
});

describe('送出隊伍訊息', () => {
  async function openRaid(messages: ChatMessage[] = []) {
    const served = serveParties([raid], { [raid.id]: messages });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    choose(/炎魔兩場/);
    await waitFor(() => {
      expect(button('送出').disabled).toBe(false);
    });
    return served;
  }

  it('送到該隊的聊天室，後端廣播的同一則不重複顯示', async () => {
    await openRaid();
    expect(log().textContent).toBe('尚無聊天訊息');
    expect(screen.getByRole('textbox', { name: '傳訊息到隊伍' })).toBeTruthy();
    send('我到入口了');
    expect(rows()).toEqual(['星野凜｜#AB123456｜傳送中｜我到入口了']);
    expect(FakeSocket.last.chats).toMatchObject([{ room: place(raid), body: '我到入口了' }]);
    accept(9);
    receive(said(9, '我到入口了', { sender: roles.hoshino }), place(raid));
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '星野凜｜#AB123456｜20:46｜我到入口了']);
    });
  });

  it('目前角色不在這支隊伍時說明原因，文字放回輸入框', async () => {
    await openRaid();
    send('我到了');
    reply({ op: 'error', code: 'ACCESS_FORBIDDEN', message: '' });
    expect(screen.getByRole('alert').textContent).toBe(
      '目前角色不在這支隊伍，請切換角色後再傳送。',
    );
    expect(input().value).toBe('我到了');
    expect(rows()).toEqual([]);
  });

  it('其他分頁已換成不在這支隊伍的角色時，還沒有結果的訊息都放回輸入框並重讀目前角色', async () => {
    const { state } = serveMember();
    await openRaid();
    send('第一則');
    send('第二則');
    state.me = { ...state.me, character: { ...roles.hoshino, ...roles.aoi } };
    reply({ op: 'error', code: 'ACCESS_FORBIDDEN', message: '' }, 0);
    expect(input().value).toBe('第一則 第二則');
    expect(rows()).toEqual([]);
    await within(screen.getByRole('banner')).findByText('青嵐');
    expect(input().value).toBe('第一則 第二則');
    expect(screen.getByRole('alert').textContent).toBe(
      '目前角色不在這支隊伍，請切換角色後再傳送。',
    );
  });

  it('隊伍傳送太頻繁時，大廳聊天仍可送出。草稿依聊天室各自保留', async () => {
    await openRaid();
    send('第一則');
    reply(LIMITED);
    expect(input().value).toBe('傳送太頻繁，4 秒後可再傳送');
    choose('大廳聊天');
    expect(input().value).toBe('');
    expect(input().readOnly).toBe(false);
    type('大廳的草稿');
    choose(/炎魔兩場/);
    expect(rows()).toEqual(['星野凜｜#AB123456｜未送出｜第一則']);
    await advance(4000);
    expect(FakeSocket.last.chats).toHaveLength(2);
    accept(3);
    type('隊伍的草稿');
    choose('大廳聊天');
    expect(input().value).toBe('大廳的草稿');
    choose(/炎魔兩場/);
    expect(input().value).toBe('隊伍的草稿');
  });

  it('紀錄讀取失敗時說明原因，可以重試', async () => {
    const parties = serveParties([raid], { [raid.id]: [said(1, '我到了')] });
    server.use(
      http.get(base + '/parties/:id/messages', () => problem(400, 'REQUEST_VALIDATION_FAILED'), {
        once: true,
      }),
    );
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    choose(/炎魔兩場/);
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(button('重試'));
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(parties.read).toHaveBeenCalledWith(raid.id);
  });
});

describe('失去資格', () => {
  it.each(['撤銷推播', '訂閱被拒'])(
    '隊聊歷史限流後收到%s，重新核對在隊也要等原期限',
    async (cause) => {
      serveParties([raid, dragon], { [dragon.id]: [said(3, '另一隊的訊息')] });
      const history = vi.fn(() =>
        HttpResponse.json({ items: [said(2, '重試成功')], next_cursor: null }),
      );
      const first = vi.fn(() => limited());
      server.use(
        http.get(base + '/parties/' + raid.id + '/messages', () =>
          first.mock.calls.length ? history() : first(),
        ),
      );
      await open();
      await listed('大廳聊天', raid.title, dragon.title);
      choose(raid.title);
      await screen.findByRole('button', { name: /秒後可重試/ });
      await advance(3000);
      const gate = pendingResponse();
      const reread = vi.fn(async () => (await gate.promise).clone());
      server.use(
        http.get(base + '/parties', ({ request }) =>
          new URL(request.url).searchParams.has('mine') ? reread() : undefined,
        ),
      );
      if (cause === '撤銷推播') revoke({ room: place(raid) });
      else {
        const subscription = FakeSocket.last.sent.find(
          (frame) => frame.op === 'subscribe' && frame.room === place(raid),
        );
        expect(subscription).toBeDefined();
        act(() => {
          FakeSocket.last.receive({
            op: 'error',
            ref: subscription?.ref,
            code: 'ACCESS_FORBIDDEN',
            message: '',
          });
        });
      }
      try {
        await listed('大廳聊天', dragon.title);
        choose(dragon.title);
        expect(await screen.findByText('另一隊的訊息')).toBeTruthy();
        await waitFor(() => {
          expect(reread).toHaveBeenCalled();
        });
      } finally {
        gate.resolve(HttpResponse.json({ items: [raid, dragon], next_cursor: null }));
      }
      await listed('大廳聊天', raid.title, dragon.title);
      choose(raid.title);
      await advance(300);
      expect(history).not.toHaveBeenCalled();
      await advance(30_000);
      await screen.findByText('重試成功');
      expect(history).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ['room', { room: place(raid) }],
    ['rooms', { rooms: ['party:' + raid.id, place(raid)] }],
    ['room_prefixes', { room_prefixes: ['party:' + raid.id] }],
  ])('以 %s 撤銷時立即移除入口並回到大廳聊天，不等重讀', async (_, data) => {
    const { read } = serveParties([raid, dragon], { [raid.id]: [said(1, '我到了')] });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    choose(/炎魔兩場/);
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    await advance(3000);
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine')
          ? new Promise<never>(() => undefined)
          : undefined,
      ),
    );
    read.mockClear();
    revoke(data);
    await listed('大廳聊天', '龍王首推，會帶流程');
    expect(title()).toBe('大廳聊天');
    expect(screen.queryByText('我到了')).toBeNull();
    await reconnect();
    expect(FakeSocket.last.partyRooms).not.toContain(place(raid));
  });

  it.each(['訂閱', '歷史'])('隊聊%s被拒時只撤下該房，重讀失敗仍保留其他隊聊', async (stage) => {
    serveParties([raid, dragon], { [raid.id]: [said(1, '我到了')] });
    await open();
    await listed('大廳聊天', raid.title, dragon.title);
    choose(/炎魔兩場/);
    await screen.findByText('我到了');
    await advance(3000);
    const read = vi.fn(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    server.use(
      http.get(base + '/parties', () => read()),
      http.get(base + '/parties/' + raid.id + '/messages', () => problem(403, 'ACCESS_FORBIDDEN')),
    );
    const subscription = FakeSocket.last.sent.find(
      (frame) => frame.op === 'subscribe' && frame.room === place(raid),
    );
    expect(subscription).toBeDefined();
    act(() => {
      FakeSocket.last.receive(
        stage === '訂閱'
          ? { op: 'error', ref: subscription?.ref, code: 'ACCESS_FORBIDDEN', message: '' }
          : { op: 'ack', ref: subscription?.ref },
      );
    });
    await listed('大廳聊天', dragon.title);
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    expect(title()).toBe('大廳聊天');
    expect(screen.queryByText('我到了')).toBeNull();
  });

  it('撤銷前就開始的讀取稍後才回來時，已移除的隊伍不會重新出現', async () => {
    const { state } = serveParties([raid, dragon]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    await advance(3000);
    const { promise, resolve } = pendingResponse();
    const reading = vi.fn();
    server.use(
      http.get(base + '/parties', ({ request }) => {
        if (!new URL(request.url).searchParams.has('mine') || reading.mock.calls.length) return;
        reading();
        return promise;
      }),
    );
    act(() => {
      FakeSocket.last.emit(
        'parties.changed',
        { party_id: raid.id, revision: 99 },
        'parties:public',
      );
    });
    await waitFor(() => {
      expect(reading).toHaveBeenCalledOnce();
    });
    state.parties = [dragon];
    revoke({ room: place(raid) });
    await listed('大廳聊天', '龍王首推，會帶流程');
    resolve(HttpResponse.json({ items: [raid, dragon], next_cursor: null }));
    await advance(500);
    expect(entries()).toEqual(['大廳聊天', '龍王首推，會帶流程']);
  });

  it('同時失去兩支隊伍的資格時，兩個入口都立即移除', async () => {
    serveParties([raid, dragon]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合', '龍王首推，會帶流程');
    await advance(3000);
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine')
          ? new Promise<never>(() => undefined)
          : undefined,
      ),
    );
    act(() => {
      FakeSocket.last.emit('subscription.revoked', { room: place(raid) });
      FakeSocket.last.emit('subscription.revoked', { room: place(dragon) });
    });
    await listed('大廳聊天');
  });

  it('第一次讀取還沒完成就失去資格時，不沿用撤銷前的名單', async () => {
    serveParties([dragon]);
    const { promise, resolve } = pendingResponse();
    const reading = vi.fn();
    server.use(
      http.get(base + '/parties', ({ request }) => {
        if (!new URL(request.url).searchParams.has('mine') || reading.mock.calls.length) return;
        reading();
        return promise;
      }),
    );
    await open();
    await waitFor(() => {
      expect(reading).toHaveBeenCalledOnce();
    });
    revoke({ room: place(raid) });
    resolve(HttpResponse.json({ items: [raid, dragon], next_cursor: null }));
    await listed('大廳聊天', '龍王首推，會帶流程');
  });

  it('重讀後仍在隊時重新出現並重新訂閱，不自動切換', async () => {
    const { read } = serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    await waitFor(() => {
      expect(FakeSocket.last.partyRooms).toContain(place(raid));
    });
    await advance(3000);
    const subscribed = () =>
      FakeSocket.last.partyRooms.filter((name) => name === place(raid)).length;
    const before = subscribed();
    choose(/炎魔兩場/);
    read.mockClear();
    const { promise, resolve } = pendingResponse();
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine') ? promise : undefined,
      ),
    );
    revoke({ room: place(raid) });
    await listed('大廳聊天');
    resolve(HttpResponse.json({ items: [raid], next_cursor: null }));
    await listed('大廳聊天', '炎魔兩場・入口集合');
    expect(title()).toBe('大廳聊天');
    expect(subscribed()).toBe(before + 1);
    await waitFor(() => {
      expect(read).toHaveBeenCalledWith(raid.id);
    });
  });

  it('和自己的隊伍聊天無關的撤銷不影響清單', async () => {
    const { readMine } = serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    await advance(3000);
    readMine.mockClear();
    revoke({ room: 'party:' + dragon.id });
    await advance(3000);
    expect(entries()).toEqual(['大廳聊天', '炎魔兩場・入口集合']);
    expect(readMine).not.toHaveBeenCalled();
  });

  it('重新確認身分期間先隱藏隊伍聊天，仍是同一個帳號時恢復，輸入與送出中的文字仍在', async () => {
    const { read, readMine } = serveParties([raid], { [raid.id]: [said(1, '我到了')] });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    choose(/炎魔兩場/);
    await waitFor(() => {
      expect(button('送出').disabled).toBe(false);
    });
    send('第一則');
    type('還沒打完');
    receive(said(2, '出發'), place(raid));
    const { promise, resolve } = pendingResponse();
    const same: unknown = await (await fetch(base + '/me')).json();
    server.use(http.get(base + '/me', () => promise));
    act(() => {
      emitSessionEvent('changed');
    });
    await waitFor(() => {
      expect(title()).toBe('大廳聊天');
    });
    expect(entries()).toEqual(['大廳聊天']);
    expect(screen.queryByRole('log', { name: '隊伍聊天訊息' })).toBeNull();
    // 重連後會重讀所有內容。還不知道是誰時，不讀取需要登入的內容。
    read.mockClear();
    readMine.mockClear();
    act(() => {
      FakeSocket.last.accept();
    });
    await advance(6000);
    expect(read).not.toHaveBeenCalled();
    expect(readMine).not.toHaveBeenCalled();
    resolve(HttpResponse.json(same as object));
    await listed('大廳聊天', '炎魔兩場・入口集合');
    expect(title()).toBe('炎魔兩場・入口集合');
    expect(input().value).toBe('第一則 還沒打完');
    await waitFor(() => {
      expect(read).toHaveBeenCalledWith(raid.id);
      expect(readMine).toHaveBeenCalled();
    });
  });

  it('重新確認身分期間不把大廳的 tag 當成看過', async () => {
    serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    choose(/炎魔兩場/);
    receive(said(1, '@星野凜 要一起嗎', taggedMe));
    await listed('大廳聊天，1 則 tag 你的訊息', '炎魔兩場・入口集合');
    const { promise, resolve } = pendingResponse();
    const same: unknown = await (await fetch(base + '/me')).json();
    server.use(http.get(base + '/me', () => promise));
    act(() => {
      emitSessionEvent('changed');
    });
    await listed('大廳聊天');
    resolve(HttpResponse.json(same as object));
    await listed('大廳聊天，1 則 tag 你的訊息', '炎魔兩場・入口集合');
  });

  it('換帳號後移除前一個帳號的內容與未讀數，同一間房重新讀取', async () => {
    const { state, read } = serveParties([raid], { [raid.id]: [said(1, '只有前一個帳號看得到')] });
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    choose(/炎魔兩場/);
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    type('前一個帳號的草稿');
    receive(said(2, '也是'), place(raid));
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    state.messages = { [raid.id]: [said(5, '新帳號的第一則')] };
    read.mockClear();
    act(() => {
      emitSessionEvent('changed');
    });
    await advance(100);
    act(() => {
      FakeSocket.last.accept();
    });
    await waitFor(() => {
      expect(read).toHaveBeenCalledWith(raid.id);
    });
    await listed('大廳聊天', '炎魔兩場・入口集合');
    expect(title()).toBe('大廳聊天');
    choose(/炎魔兩場/);
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '白桃氣泡｜20:46｜新帳號的第一則']);
    });
    expect(input().value).toBe('');
  });

  it('登出後清單只留下大廳聊天', async () => {
    serveParties([raid]);
    await open();
    await listed('大廳聊天', '炎魔兩場・入口集合');
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    act(() => {
      emitSessionEvent('changed');
    });
    await listed('大廳聊天');
  });
});

describe('較早送出的讀取晚到', () => {
  const guildId = '01a23ecd-d6b0-7a12-8256-2496582960b1';
  const page = (items: unknown[]) => HttpResponse.json({ items, next_cursor: null });
  const leader = slot(5, { member: seated(roles.hoshino, { role: 'LEADER' }) });

  /** 之後重讀在隊的房間都被限流。 */
  function limitMine() {
    const mine = vi.fn(() => limited());
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine') ? mine() : undefined,
      ),
    );
    return mine;
  }
  function closeRoom() {
    fireEvent.click(button('關閉房間'));
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '關閉房間' }));
  }

  it('首次公會清單已排除公會，較早送出的房間詳情晚到也不顯示', async () => {
    const roster = pendingResponse();
    const old = pendingResponse();
    const served = servePage({ is_member: true }, seat);
    served.state.party = {
      ...served.state.party,
      scope: 'GUILD',
      guild_id: guildId,
      note: '會內集合地點',
    };
    served.read
      .mockImplementationOnce(() => old.promise)
      .mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    serveParties([dragon]);
    const memberships = vi.fn(() => roster.promise);
    server.use(http.get(base + '/me/guilds', () => memberships()));
    const { client } = await open('/parties/' + raid.id);
    await waitFor(() => {
      expect(served.read).toHaveBeenCalledOnce();
      expect(memberships).toHaveBeenCalled();
    });
    roster.resolve(page([]));
    await waitFor(() => {
      expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(0);
    });
    const shown = vi.fn();
    const view = new MutationObserver(() => {
      if (screen.queryByText('會內集合地點')) shown();
    });
    view.observe(document.body, { childList: true, subtree: true });
    old.resolve(HttpResponse.json(served.state.party));
    await waitFor(() => {
      expect(served.read).toHaveBeenCalledTimes(2);
      expect(client.isFetching({ queryKey: ['party', 'detail', raid.id] })).toBe(0);
    });
    await advance(300);
    view.disconnect();
    expect(shown).not.toHaveBeenCalled();
    expect(entries()).toContain(dragon.title);
    expect(served.read).toHaveBeenCalledTimes(2);
    expect(memberships).toHaveBeenCalledOnce();
  });

  it('詳情先反映新職務，稍晚才收到降職推播且重讀受限時，隊員仍可看房並離開隊伍', async () => {
    const served = servePage({ is_member: true }, seat);
    served.state.party = {
      ...served.state.party,
      scope: 'GUILD',
      guild_id: guildId,
      note: '隊員仍可看的備註',
    };
    serveParties([]);
    const membership = {
      id: guildId,
      name: '甲會',
      join_mode: 'APPROVAL',
      my_role: 'OFFICER',
      joined_at: '2026-12-18T08:00:00Z',
    };
    const detail = pendingResponse();
    served.read.mockImplementationOnce(() => detail.promise);
    server.use(
      http.get(base + '/me/guilds', () => page([membership])),
      http.get(base + '/guilds/' + guildId + '/messages', () => page([])),
    );
    const { client } = await open('/parties/' + raid.id);
    await waitFor(() => {
      expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([membership]);
      expect(served.read).toHaveBeenCalled();
    });
    membership.my_role = 'MEMBER';
    detail.resolve(HttpResponse.json(served.state.party));
    await screen.findByText('隊員仍可看的備註');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    served.read.mockClear();
    served.read.mockImplementation(() => limited());
    act(() => {
      FakeSocket.last.emit(
        'guild.member_role_changed',
        { guild_id: guildId, account_id: member.account.id, role: 'MEMBER' },
        'guild:' + guildId,
      );
    });
    await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', raid.id] }));
    await waitFor(() => {
      expect(served.read).toHaveBeenCalledOnce();
      expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    });
    await advance(300);
    expect(screen.getByText('隊員仍可看的備註')).toBeTruthy();
    expect(screen.getByRole('button', { name: '離開隊伍' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
  });

  it('關房後核對仍開放但已不在隊，在隊清單受限也撤下該房隊聊，保留其他隊伍', async () => {
    const served = servePage({ is_member: true, is_manager: true }, leader);
    serveParties([raid, dragon], { [raid.id]: [said(1, '離隊前的對話')] });
    const { client } = await open('/parties/' + raid.id);
    await listed('大廳聊天', raid.title, dragon.title);
    choose(raid.title);
    await screen.findByText('離隊前的對話');
    const next = party(2, { title: raid.title, note: '最新的公開備註' }, [slot(5), slot(6)]);
    const check = vi.fn(() => HttpResponse.json(next));
    let mine = vi.fn();
    served.close.mockImplementationOnce(() => {
      mine = limitMine();
      served.read.mockImplementationOnce(check).mockImplementation(() => limited());
      return problem(404, 'PARTY_NOT_FOUND');
    });
    closeRoom();
    await waitFor(() => {
      expect(check).toHaveBeenCalledOnce();
      expect(mine).toHaveBeenCalled();
      expect(client.isMutating()).toBe(0);
    });
    await advance(300);
    expect(entries()).toEqual(['大廳聊天', dragon.title]);
    expect(screen.queryByText('離隊前的對話')).toBeNull();
    expect(screen.getByText('最新的公開備註')).toBeTruthy();
  });

  it.each(['房間重讀', '關房核對'])(
    '%s改為要求密碼且在隊清單受限時，撤下該房隊聊，保留其他隊伍',
    async (event) => {
      const served = servePage({ is_member: true, is_manager: true }, leader);
      serveParties([raid, dragon], { [raid.id]: [said(1, '離隊前的對話')] });
      const { client } = await open('/parties/' + raid.id);
      await listed('大廳聊天', raid.title, dragon.title);
      choose(raid.title);
      await screen.findByText('離隊前的對話');
      const mine = limitMine();
      const check = vi.fn(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
      served.read.mockImplementation(check);
      if (event === '關房核對') {
        served.close.mockImplementationOnce(() => problem(404, 'PARTY_NOT_FOUND'));
        closeRoom();
      } else {
        await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', raid.id] }));
      }
      await waitFor(() => {
        expect(check).toHaveBeenCalled();
        expect(mine).toHaveBeenCalled();
        expect(client.isMutating()).toBe(0);
      });
      await advance(300);
      expect(entries()).toEqual(['大廳聊天', dragon.title]);
      expect(screen.queryByText('離隊前的對話')).toBeNull();
    },
  );

  it('隊聊撤銷後在隊清單受限，期滿自動補讀一次，確認仍在隊就恢復', async () => {
    const { state } = serveParties([raid, dragon]);
    await open();
    await listed('大廳聊天', raid.title, dragon.title);
    await advance(3000);
    const mine = vi
      .fn<() => Response>(() => page(state.parties))
      .mockImplementationOnce(() => limited());
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine') ? mine() : undefined,
      ),
    );
    revoke({ room: place(raid) });
    await listed('大廳聊天', dragon.title);
    await advance(29_000);
    expect(mine).toHaveBeenCalledOnce();
    expect(entries()).toEqual(['大廳聊天', dragon.title]);
    await advance(2000);
    await listed('大廳聊天', raid.title, dragon.title);
    expect(mine).toHaveBeenCalledTimes(2);
  });

  it.each(['找不到', '已關閉'])(
    '關房後的重讀被較新的一次取代，晚到的「%s」不覆蓋管理資格，也不說明已不是房主',
    async (result) => {
      const served = servePage({ is_member: true, is_manager: true }, leader);
      serveParties([raid]);
      const { client, router } = await open('/parties/' + raid.id);
      await screen.findByRole('button', { name: '關閉房間' });
      const gate = pendingResponse();
      const check = vi.fn(() => gate.promise);
      served.close.mockImplementationOnce(() => problem(404, 'PARTY_NOT_FOUND'));
      served.read
        .mockImplementationOnce(check)
        .mockImplementationOnce(() =>
          HttpResponse.json({ ...served.state.party, note: '更新後仍有管理權' }),
        )
        .mockImplementation(() => limited());
      closeRoom();
      await waitFor(() => {
        expect(check).toHaveBeenCalled();
      });
      await act(() => restartQueries(client, { queryKey: ['party', 'detail', raid.id] }));
      await screen.findByText('更新後仍有管理權');
      gate.resolve(
        result === '找不到'
          ? problem(404, 'PARTY_NOT_FOUND')
          : HttpResponse.json({ ...served.state.party, status: 'CLOSED' }),
      );
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      await advance(300);
      expect(router.state.location.pathname).toBe('/parties/' + raid.id);
      expect(screen.queryByText(/你已不是房主/)).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByText('更新後仍有管理權')).toBeTruthy();
      expect(screen.getByRole('button', { name: '編輯房間' })).toBeTruthy();
      expect(entries()).toContain(raid.title);
    },
  );

  it.each(['重新連線', '倒數屆滿'])(
    '甲房有待確認的訊息時撤權，%s後不重送，乙房照常送出一次',
    async (mode) => {
      const { state } = serveParties([raid, dragon]);
      await open();
      await listed('大廳聊天', raid.title, dragon.title);
      choose(raid.title);
      await waitFor(() => {
        expect(button('送出').disabled).toBe(false);
      });
      send('甲房還沒確認的訊息');
      if (mode === '倒數屆滿') reply(LIMITED);
      const before = FakeSocket.last;
      expect(before.chats).toHaveLength(1);
      state.parties = [dragon];
      revoke({ room: place(raid) });
      await listed('大廳聊天', dragon.title);
      if (mode === '重新連線') await reconnect();
      await advance(6000);
      const chats = () => [...new Set([before, FakeSocket.last])].flatMap((socket) => socket.chats);
      expect(chats()).toMatchObject([{ room: place(raid), body: '甲房還沒確認的訊息' }]);
      expect(entries()).toEqual(['大廳聊天', dragon.title]);
      choose(dragon.title);
      await waitFor(() => {
        expect(button('送出').disabled).toBe(false);
      });
      send('乙房的訊息');
      await advance(100);
      expect(chats().slice(1)).toMatchObject([{ room: place(dragon), body: '乙房的訊息' }]);
    },
  );
});
