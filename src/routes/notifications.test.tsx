import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publicRooms, server } from '../mocks/server';
import { advance, button, dialog, openApp, setWidth } from '../mocks/app';
import { FakeSocket } from '../mocks/fake-socket';
import {
  base,
  guest,
  limited,
  member,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { actor, notice, serveNotifications } from '../features/messaging/fixtures';
import { idleNotice, jobs, party, room, serveParty } from '../features/party/fixtures';
import { emitSessionEvent } from '../shared/api/session-events';
import '../features/messaging/components/notification-panel';

const KEY = /^[0-9a-f-]{36}$/;
const raid = party(2, { title: '炎魔速刷，缺一主教' });
const dragon = party(3, { title: '龍王首推，會帶流程' });
const read_at = '2026-12-24T12:49:00Z';

const applied = notice(
  1,
  'party.application_created',
  { party_id: raid.id, party_title: raid.title },
  { actor: actor('小莓果') },
);
const accepted = notice(
  2,
  'party.application_accepted',
  { party_id: dragon.id, party_title: dragon.title },
  { created_at: '2026-12-24T11:05:00Z' },
);
const left = notice(
  3,
  'party.member_left',
  { party_id: raid.id },
  { actor: actor('阿曜'), created_at: '2026-12-23T15:10:00Z', read_at },
);
const guild = notice(
  4,
  'guild.join_request_reviewed',
  { guild_id: '01a23ecd-5555-7000-8000-000000000001', status: 'ACCEPTED', guild_name: '白夜航線' },
  { created_at: '2026-12-20T13:18:00Z' },
);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    // 臺灣時間 2026-12-24 20:50。
    now: new Date('2026-12-24T12:50:00Z'),
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(640);
  serveMember();
  server.use(
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: jobs, next_cursor: null }),
    ),
    publicRooms(() => HttpResponse.json({ items: [room(2, raid.title)], next_cursor: null })),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  setWidth(1024);
  // 查詢的連線狀態由所有案例共用，離線的案例結束後要恢復。
  window.dispatchEvent(new Event('online'));
});

function signedOut() {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
}

/** 頂列的鈴鐺，名稱包含未讀數。 */
const bell = () => within(screen.getByRole('banner')).getByRole('button', { name: /^通知/ });
const nav = () => within(screen.getByRole('navigation', { name: '主要導覽' }));
/** 手機的「通知」分頁，名稱包含未讀數。 */
const tab = () => nav().getByRole('button', { name: /通知$/ });
const panel = () => screen.getByRole('region', { name: '通知' });
const inPanel = () => within(panel());
const closed = () => screen.queryByRole('region', { name: '通知' }) === null;

/** 等到讀完身分與未讀數。 */
async function badge(expected: string) {
  await waitFor(() => {
    expect(bell().textContent).toBe(expected);
  });
}

function content(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden]').forEach((decoration) => {
    decoration.remove();
  });
  return Array.from(copy.querySelectorAll('span, time'))
    .filter((part) => !part.children.length && part.textContent)
    .map((part) => part.textContent)
    .join('｜');
}
/** 每一則的文字，依畫面順序。 */
const rows = () => inPanel().queryAllByRole('listitem').map(content);
async function listed(...expected: string[]) {
  await waitFor(() => {
    expect(rows()).toEqual(expected);
  });
}
function choose(name: RegExp) {
  fireEvent.click(inPanel().getByRole('button', { name }));
}
const path = (id: string) => '/parties/' + id;

/** 在桌機開啟網站並展開通知。 */
async function open(from = '/', heading = '隊伍詳情') {
  const app = await openApp(from);
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: '登入中' })).toBeNull();
  });
  // 房間頁載入後會把焦點移到標題，要等到移完才展開。
  if (from.startsWith('/parties/')) await screen.findByRole('heading', { name: heading });
  act(() => {
    FakeSocket.last.accept();
  });
  fireEvent.click(bell());
  return app;
}

/** 在目前的焦點按下 Esc。 */
function pressEscape() {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
}

/** 等到讀取重試多次後仍然失敗。 */
async function failed() {
  for (let count = 0; count < 5; count++) await advance(5000);
  return inPanel().findByRole('alert');
}

function arrive(item: ReturnType<typeof notice>) {
  const { id: notification_id, type, data, actor, created_at } = item;
  act(() => {
    FakeSocket.last.emit(
      'notification.created',
      { notification_id, type, data, actor, created_at },
      'account:1',
    );
  });
}

describe('未讀徽章', () => {
  it('沒有打開通知時只讀取未讀數，數字以後端為準', async () => {
    const { state, list } = serveNotifications(applied, left);
    state.unread = 7;
    await openApp();
    await badge('通知77 則未讀');
    expect(list).not.toHaveBeenCalled();
  });

  it('沒有未讀時不顯示，超過 99 則顯示 99+', async () => {
    const { state } = serveNotifications(left);
    await openApp();
    await badge('通知');
    act(() => {
      FakeSocket.last.accept();
    });
    state.unread = 100;
    arrive(applied);
    await badge('通知99+100 則未讀');
  });

  it('收到通知時重讀清單與未讀數，短時間內多次只重讀一次', async () => {
    const { state, list, count } = serveNotifications(left);
    await open();
    await listed('阿曜已離開隊伍｜23:10');
    list.mockClear();
    count.mockClear();
    state.items = [applied, left];
    arrive(applied);
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48', '阿曜已離開隊伍｜23:10');
    await badge('通知11 則未讀');
    state.items = [guild, applied, left];
    arrive(guild);
    arrive(guild);
    await advance(3000);
    await badge('通知22 則未讀');
    expect(count).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('未登入時不讀取，也不顯示數字', async () => {
    signedOut();
    const { count, list } = serveNotifications(applied);
    await open();
    await inPanel().findByText('登入或建立訪客後，就能收到通知。');
    expect(bell().textContent).toBe('通知');
    expect(count).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });

  it('換帳號後不顯示前一個帳號的數字與清單', async () => {
    const { list } = serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    const next = pendingResponse();
    list.mockImplementation(() => next.promise);
    server.use(
      http.get(base + '/me', () => HttpResponse.json(otherAccount)),
      http.get(base + '/me/notifications/unread-count', () => new Promise<never>(() => undefined)),
    );
    act(() => {
      emitSessionEvent('changed');
    });
    await within(screen.getByRole('banner')).findByText('雨音');
    expect(bell().textContent).toBe('通知');
    expect(rows()).toEqual([]);
    next.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    await inPanel().findByText('目前沒有通知');
  });
});

function rereadOnFocus() {
  const me = pendingResponse();
  // 回到前景與公會會籍核對都會讀取身分，每個請求需要獨立的回應本文。
  const read = vi.fn(async () => (await me.promise).clone());
  server.use(http.get(base + '/me', read));
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  return { ...me, read };
}

describe('沒收到換人通知，回到前景才發現已換人', () => {
  /** 清單已顯示，之後的身分重讀由 me 控制，通知已是 Cookie 目前帳號的內容。 */
  async function setup() {
    const served = serveNotifications(applied);
    const { client } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    served.state.items = [guild, accepted];
    const me = rereadOnFocus();
    await advance(100);
    return { ...served, me };
  }
  afterEach(() => {
    focusManager.setFocused(undefined);
  });

  it('確認身分前不顯示讀到的內容，仍是同一個帳號時才更新', async () => {
    const { me } = await setup();
    expect(rows()).toEqual(['未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48']);
    expect(bell().textContent).toBe('通知11 則未讀');
    me.resolve(HttpResponse.json(member));
    await listed(
      '未讀｜你的公會申請已通過｜白夜航線｜21:18',
      '未讀｜你的申請已通過｜龍王首推，會帶流程｜19:05',
    );
    await badge('通知22 則未讀');
  });

  it('連續回到前景，前一次身分回應不能放行後來才讀到的通知', async () => {
    const { state } = serveNotifications(applied);
    const { client } = await open();
    const old = '未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48';
    await listed(old);
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    // 通知先回來時，不應仰賴另一個功能晚一步核對會員身分。
    const guilds = pendingResponse();
    server.use(http.get(base + '/me/guilds', async () => (await guilds.promise).clone()));
    const first = rereadOnFocus();
    await waitFor(() => {
      expect(first.read).toHaveBeenCalled();
    });
    state.items = [guild, accepted];
    const next = rereadOnFocus();
    await advance(100);
    first.resolve(HttpResponse.json(member));
    try {
      await advance(100);
      expect(rows()).toEqual([old]);
      expect(bell().textContent).toBe('通知11 則未讀');
    } finally {
      guilds.resolve(HttpResponse.json({ items: [], next_cursor: null }));
      next.resolve(HttpResponse.json(otherAccount));
    }
    await within(screen.getByRole('banner')).findByText('雨音');
    await listed(
      '未讀｜你的公會申請已通過｜白夜航線｜21:18',
      '未讀｜你的申請已通過｜龍王首推，會帶流程｜19:05',
    );
    await badge('通知22 則未讀');
  });

  it.each(['首次載入', '清空身分後'])('%s連續切回前景只用最新帳號的通知', async (phase) => {
    const { state, list, count, readAll, clear } = serveNotifications(applied);
    if (phase === '清空身分後') {
      await open();
      await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    }
    const initial = pendingResponse();
    const read = vi.fn(async () => (await initial.promise).clone());
    server.use(http.get(base + '/me', read));
    if (phase === '首次載入') {
      await openApp();
      fireEvent.click(bell());
    } else {
      act(() => {
        emitSessionEvent('changed');
      });
    }
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(rows()).toEqual([]);
    });
    list.mockClear();
    count.mockClear();
    const previous = FakeSocket.last;
    const first = rereadOnFocus();
    await advance(100);
    state.items = [guild];
    const latest = rereadOnFocus();
    await advance(100);
    initial.resolve(HttpResponse.json(member));
    first.resolve(HttpResponse.json(member));
    try {
      await advance(200);
      expect(list).not.toHaveBeenCalled();
      expect(count).not.toHaveBeenCalled();
      expect(rows()).toEqual([]);
      expect(bell().textContent).toBe('通知');
      expect(inPanel().queryByRole('button', { name: '全部清除' })).toBeNull();
      expect(first.read).toHaveBeenCalled();
      expect(latest.read).toHaveBeenCalled();
    } finally {
      latest.resolve(HttpResponse.json(otherAccount));
    }
    await within(screen.getByRole('banner')).findByText('雨音');
    expect(FakeSocket.last).not.toBe(previous);
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    await badge('通知11 則未讀');
    choose(/全部清除/);
    await inPanel().findByText('目前沒有通知');
    expect(readAll).toHaveBeenCalledOnce();
    expect(clear).toHaveBeenCalledOnce();
  });

  it.each(['全部已讀', '全部清除'])('確認身分前按「%s」，已換人就不送出', async (name) => {
    const { me, readAll, clear } = await setup();
    choose(new RegExp(name));
    await advance(100);
    expect(readAll).not.toHaveBeenCalled();
    me.resolve(HttpResponse.json(otherAccount));
    await within(screen.getByRole('banner')).findByText('雨音');
    await advance(1000);
    expect(readAll).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it.each([
    ['同一個帳號', member],
    ['別的帳號', otherAccount],
  ])('身分讀不到時只說明失敗，按「重試」讀到%s後顯示它的通知', async (_, next) => {
    const { me, state, list, readAll, clear } = await setup();
    state.items = [guild];
    const broken = () => problem(500, 'SYSTEM_INTERNAL_ERROR');
    server.use(http.get(base + '/me', broken));
    list.mockClear();
    choose(/全部清除/);
    me.resolve(broken());
    expect((await failed()).textContent).toBe('無法取得通知。');
    expect(rows()).toEqual([]);
    expect(bell().textContent).toBe('通知');
    expect(
      inPanel()
        .getAllByRole('button')
        .map(({ textContent }) => textContent),
    ).toEqual(['重試']);
    expect(readAll).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
    server.use(http.get(base + '/me', () => HttpResponse.json(next)));
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    await badge('通知11 則未讀');
  });

  it('身分重讀被限流時倒數，結束後才能重試', async () => {
    const { me, state, list } = await setup();
    state.items = [guild];
    list.mockClear();
    me.resolve(limited('REQUEST_RATE_LIMITED', 3));
    expect((await inPanel().findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    const waiting = inPanel().getByRole<HTMLButtonElement>('button', { name: '3 秒後可重試' });
    expect(waiting.disabled).toBe(true);
    expect(inPanel().getAllByRole('button')).toEqual([waiting]);
    server.use(http.get(base + '/me', () => HttpResponse.json(member)));
    await advance(3000);
    expect(list).not.toHaveBeenCalled();
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    await badge('通知11 則未讀');
  });

  it('未登入時身分重讀失敗，改為說明原因並提供重試，恢復後再引導登入', async () => {
    signedOut();
    const { list } = serveNotifications(applied);
    await open();
    const guide = '登入或建立訪客後，就能收到通知。';
    await inPanel().findByText(guide);
    server.use(http.get(base + '/me', () => limited('REQUEST_RATE_LIMITED', 3)));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    expect((await inPanel().findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    expect(inPanel().queryByText(guide)).toBeNull();
    expect(inPanel().getAllByRole('button')).toEqual([
      inPanel().getByRole('button', { name: '3 秒後可重試' }),
    ]);
    signedOut();
    await advance(3000);
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await inPanel().findByText(guide);
    expect(list).not.toHaveBeenCalled();
  });

  it.each(['全部已讀', '全部清除'])('分頁漏收換人通知時，%s前先確認帳號', async (action) => {
    const { readAll, clear } = serveNotifications(applied);
    const { client } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    choose(new RegExp(action));
    await advance(500);
    expect(readAll).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    await within(screen.getByRole('banner')).findByText('雨音');
  });

  it.each(['會員', '訪客'])('%s漏收換人通知時，重讀清單不能採用新帳號的內容', async (kind) => {
    if (kind === '訪客') server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    const { state } = serveNotifications(applied);
    const { client } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const check = pendingResponse();
    const read = vi.fn(async () => (await check.promise).clone());
    server.use(http.get(base + '/me', read));
    state.items = [guild, accepted];
    try {
      arrive(guild);
      await advance(3000);
      expect(rows()).toEqual(['未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48']);
      expect(bell().textContent).toBe('通知11 則未讀');
      expect(read).toHaveBeenCalled();
    } finally {
      check.resolve(HttpResponse.json(otherAccount));
    }
    await within(screen.getByRole('banner')).findByText('雨音');
  });

  it('單筆通知在換人後不送出已讀，清單也不沿用舊帳號', async () => {
    serveParty(raid);
    const { read, state } = serveNotifications(applied);
    const { client } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    state.items = [guild, accepted];
    choose(/小莓果/);
    await advance(500);
    expect(read).not.toHaveBeenCalled();
    await within(screen.getByRole('banner')).findByText('雨音');
  });

  it('同一訪客核對帳號後仍能全部清除', async () => {
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    const { readAll, clear } = serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/全部清除/);
    await waitFor(() => {
      expect(clear).toHaveBeenCalledOnce();
    });
    expect(readAll).toHaveBeenCalledOnce();
  });

  it.each(['收到通知', '漏收通知'])(
    '全部清除的兩步之間換人時，%s也不清除新帳號的通知',
    async (event) => {
      const { me, readAll, clear, state } = await setup();
      me.resolve(HttpResponse.json(member));
      await badge('通知22 則未讀');
      readAll.mockImplementationOnce(() => {
        server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
        if (event === '收到通知') emitSessionEvent('changed');
        return HttpResponse.json({ updated_count: 2 });
      });
      choose(/全部清除/);
      await within(screen.getByRole('banner')).findByText('雨音');
      await advance(1000);
      expect(readAll).toHaveBeenCalledOnce();
      expect(clear).not.toHaveBeenCalled();
      expect(state.items).toHaveLength(2);
    },
  );
});

describe('桌機的下拉通知', () => {
  it('依日期分組，未讀與已讀分開標示，時間為臺灣時間', async () => {
    serveNotifications(applied, accepted, left, guild);
    const { router } = await open();
    await listed(
      '未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48',
      '未讀｜你的申請已通過｜龍王首推，會帶流程｜19:05',
      '阿曜已離開隊伍｜23:10',
      '未讀｜你的公會申請已通過｜白夜航線｜21:18',
    );
    expect(
      inPanel()
        .getAllByRole('heading', { level: 3 })
        .map(({ textContent }) => textContent),
    ).toEqual(['今天', '昨天', '12/20']);
    expect(inPanel().getByRole('heading', { level: 2 }).textContent).toBe('通知');
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
  });

  it('名稱中的 HTML 只當成文字', async () => {
    serveNotifications(
      notice(
        1,
        'party.member_joined',
        { party_id: raid.id, party_title: '<b>炎魔</b>' },
        { actor: actor('<img src=x>') },
      ),
    );
    await open();
    await listed('未讀｜<img src=x>已加入隊伍｜<b>炎魔</b>｜20:48');
    expect(panel().querySelector('img, b')).toBeNull();
  });

  it('再點一次、點其他地方、焦點移到其他地方或按 Esc 都會收起', async () => {
    serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    expect(bell().getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(bell());
    expect(closed()).toBe(true);
    expect(bell().getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(bell());
    fireEvent.pointerDown(inPanel().getByRole('heading', { name: '通知' }));
    expect(closed()).toBe(false);
    fireEvent.pointerDown(screen.getByRole('heading', { name: '所有房間' }));
    expect(closed()).toBe(true);

    fireEvent.click(bell());
    act(() => {
      button('建立房間').focus();
    });
    expect(closed()).toBe(true);

    fireEvent.click(bell());
    const first = await inPanel().findByRole('button', { name: /小莓果/ });
    first.focus();
    fireEvent.keyDown(first, { key: 'Escape' });
    expect(closed()).toBe(true);
    expect(document.activeElement).toBe(bell());
  });

  it('房間讀完把焦點移到標題時不收起，焦點留在通知', async () => {
    const { read } = serveParty(raid);
    const { promise, resolve } = pendingResponse();
    read.mockImplementationOnce(() => promise);
    serveNotifications(applied);
    await openApp(path(raid.id));
    await badge('通知11 則未讀');
    fireEvent.click(bell());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    resolve(HttpResponse.json(raid));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(closed()).toBe(false);
    expect(document.activeElement).toBe(bell());
  });

  it('下載失敗時說明原因，可以重試', async () => {
    vi.doMock('../features/messaging/components/notification-panel', () => {
      throw new Error('載入失敗');
    });
    serveNotifications(applied);
    await open();
    expect((await inPanel().findByRole('alert')).textContent).toBe(
      '無法載入通知，請重試或重新整理頁面。',
    );
    vi.doUnmock('../features/messaging/components/notification-panel');
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
  });

  it('不認得的通知略過，整頁都不認得時接著讀下一頁', async () => {
    const { state, list } = serveNotifications(
      notice(8, 'chat.mentioned' as never),
      notice(9, 'chat.mentioned' as never),
      left,
    );
    state.pageSize = 2;
    await open();
    await listed('阿曜已離開隊伍｜23:10');
    expect(list.mock.calls).toEqual([[null], ['2']]);
  });
});

describe('讀取狀態', () => {
  it('讀取中顯示骨架，沒有通知時說明，並且不顯示操作', async () => {
    const { list } = serveNotifications();
    const { promise, resolve } = pendingResponse();
    list.mockImplementationOnce(() => promise);
    await open();
    await inPanel().findByText('正在載入通知');
    resolve(HttpResponse.json({ items: [], next_cursor: null }));
    await inPanel().findByText('目前沒有通知');
    expect(inPanel().queryByText('正在載入通知')).toBeNull();
    expect(inPanel().queryAllByRole('button')).toEqual([]);
  });

  it('清單與未讀數都失敗時，重試會一起重讀，之後仍可按 Esc 收起', async () => {
    const { list, count } = serveNotifications(applied);
    list.mockImplementation(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    count.mockImplementation(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await open();
    await failed();
    expect(bell().textContent).toBe('通知');
    list.mockReset();
    count.mockReset();
    const retry = inPanel().getByRole('button', { name: '重試' });
    act(() => {
      retry.focus();
    });
    fireEvent.click(retry);
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    await badge('通知11 則未讀');
    expect(inPanel().getByRole<HTMLButtonElement>('button', { name: '全部已讀' }).disabled).toBe(
      false,
    );
    expect(panel().contains(document.activeElement)).toBe(true);
    pressEscape();
    expect(closed()).toBe(true);
    expect(document.activeElement).toBe(bell());
  });

  it('讀取失敗後可以重試', async () => {
    const { list } = serveNotifications(applied);
    list.mockImplementation(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await open();
    expect((await failed()).textContent).toBe('無法取得通知。');
    list.mockReset();
    list.mockImplementation(() => HttpResponse.json({ items: [applied], next_cursor: null }));
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
  });

  it('讀取太頻繁時倒數後才能重試', async () => {
    const { list } = serveNotifications(applied);
    list.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 3));
    await open();
    expect((await inPanel().findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    const wait = inPanel().getByRole<HTMLButtonElement>('button', { name: /秒後可重試$/ });
    expect(wait.disabled).toBe(true);
    await advance(3000);
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
  });

  it('收起後丟棄清單，再展開時重新讀取', async () => {
    const { list } = serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    const next = pendingResponse();
    list.mockImplementationOnce(() => next.promise);
    const sent = list.mock.calls.length;
    fireEvent.click(bell());
    await advance(100);
    fireEvent.click(bell());
    await inPanel().findByText('正在載入通知');
    expect(rows()).toEqual([]);
    next.resolve(HttpResponse.json({ items: [guild], next_cursor: null }));
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    expect(list).toHaveBeenCalledTimes(sent + 1);
  });

  it.each([
    ['第一次讀取', false],
    ['已有清單時重讀', true],
  ])('%s被限流，收起再展開時只繼續倒數，不提早重讀', async (_, loaded) => {
    const { list } = serveNotifications(applied);
    const row = '未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48';
    if (!loaded) list.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 10));
    await open();
    if (loaded) {
      await listed(row);
      list.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 10));
      arrive(applied);
    }
    await inPanel().findByRole('button', { name: '10 秒後可重試' });
    expect(rows()).toEqual(loaded ? [row] : []);
    expect(inPanel().getByRole('alert').textContent).toBe(
      loaded ? '無法取得最新通知。' : '操作太頻繁，請稍後再試',
    );
    const sent = list.mock.calls.length;
    fireEvent.click(bell());
    expect(closed()).toBe(true);
    await advance(4000);
    fireEvent.click(bell());
    const wait = inPanel().getByRole<HTMLButtonElement>('button', { name: '6 秒後可重試' });
    expect(wait.disabled).toBe(true);
    expect(inPanel().getByRole('alert').textContent).toBe('操作太頻繁，請稍後再試');
    expect(rows()).toEqual([]);
    await advance(6000);
    expect(list).toHaveBeenCalledTimes(sent);
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed(row);
    expect(inPanel().queryByRole('alert')).toBeNull();
    expect(list).toHaveBeenCalledTimes(sent + 1);

    fireEvent.click(bell());
    await advance(100);
    list.mockImplementationOnce(() => new Promise<never>(() => undefined));
    fireEvent.click(bell());
    await inPanel().findByText('正在載入通知');
    expect(rows()).toEqual([]);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(sent + 2);
    });
  });

  it('被限流而收起後換了帳號，再展開時不顯示前一個帳號的清單與倒數', async () => {
    const { list, state } = serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    list.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 600));
    arrive(applied);
    await inPanel().findByRole('button', { name: '600 秒後可重試' });
    fireEvent.click(bell());
    await advance(100);
    // 沒收到換人通知，回到前景時才重讀身分。
    const me = rereadOnFocus();
    state.items = [guild];
    fireEvent.click(bell());
    expect(rows()).toEqual([]);
    me.resolve(HttpResponse.json(otherAccount));
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    expect(inPanel().queryByRole('button', { name: /秒後可重試$/ })).toBeNull();
    focusManager.setFocused(undefined);
  });

  it('重讀失敗時保留原本的清單，說明不是最新內容', async () => {
    const { state, list } = serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    arrive(accepted);
    expect((await inPanel().findByRole('alert')).textContent).toBe('無法取得最新通知。');
    expect(rows()).toHaveLength(1);
    state.items = [accepted, applied];
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(inPanel().queryByRole('alert')).toBeNull();
  });

  it('身分讀取失敗時說明無法取得，重試後顯示清單', async () => {
    server.use(http.get(base + '/me', () => problem(500, 'SYSTEM_INTERNAL_ERROR')));
    serveNotifications(applied);
    await open();
    expect((await failed()).textContent).toBe('無法取得通知。');
    serveMember();
    serveNotifications(applied);
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
  });

  it('捲到底才讀下一頁，下一頁失敗時保留清單並可重試', async () => {
    const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(2000);
    const { state, list } = serveNotifications(applied, accepted, left);
    state.pageSize = 2;
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    await advance(1000);
    expect(list).toHaveBeenCalledOnce();
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    height.mockReturnValue(700);
    fireEvent.scroll(inPanel().getByRole('group', { name: '通知清單' }));
    expect((await inPanel().findByRole('alert')).textContent).toBe('無法載入更多通知。');
    expect(rows()).toHaveLength(2);
    fireEvent.click(inPanel().getByRole('button', { name: '重試' }));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(inPanel().queryByRole('alert')).toBeNull();
  });

  it('離線而沒有內容時說明無法取得，不停在載入中', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    serveNotifications(applied);
    await openApp();
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    fireEvent.click(bell());
    expect((await inPanel().findByRole('alert')).textContent).toBe('無法取得通知。');
    expect(inPanel().getByRole<HTMLButtonElement>('button', { name: '重試' }).disabled).toBe(true);
  });
});

describe('點選通知', () => {
  it('標為已讀並進入房間，收起通知，返回時回到大廳', async () => {
    serveParty(raid);
    const { read, state } = serveNotifications(applied, left);
    const { router } = await open('/?type=BOSS');
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48', '阿曜已離開隊伍｜23:10');
    choose(/小莓果/);
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(router.state.location.pathname).toBe(path(raid.id));
    expect(router.state.location.state.lobby).toEqual({ type: 'BOSS' });
    expect(closed()).toBe(true);
    await waitFor(() => {
      expect(read.mock.calls).toEqual([[applied.id, expect.stringMatching(KEY)]]);
    });
    await badge('通知');
    expect(state.items[0]?.read_at).not.toBeNull();
  });

  it('已讀的通知不再送出已讀', async () => {
    serveParty(raid);
    const { read } = serveNotifications(left);
    const { router } = await open();
    await listed('阿曜已離開隊伍｜23:10');
    choose(/阿曜/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path(raid.id));
    });
    expect(read).not.toHaveBeenCalled();
  });

  it('隱藏的房間隊員仍可進入', async () => {
    serveParty({
      ...raid,
      status: 'HIDDEN',
      hidden_reason: 'MANUAL',
      viewer: { ...raid.viewer, is_member: true },
    });
    const { read } = serveNotifications(applied);
    const { router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await screen.findByRole('heading', { name: '隊伍房間' });
    expect(router.state.location.pathname).toBe(path(raid.id));
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
  });

  it('房間已關閉時留在原畫面，在清單上方說明，5 秒後消失，仍標為已讀', async () => {
    serveParty({
      ...raid,
      status: 'CLOSED',
      close_reason: 'LEADER_CLOSED',
      closed_at: '2026-12-24T12:49:00Z',
      viewer: { ...raid.viewer, is_member: true },
    });
    const { read } = serveNotifications(applied);
    const { router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await inPanel().findByText('這間房已關閉。');
    expect(router.state.location.pathname).toBe('/');
    await listed('小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    expect(read).toHaveBeenCalledOnce();
    await advance(5000);
    expect(inPanel().queryByText('這間房已關閉。')).toBeNull();
    expect(closed()).toBe(false);
  });

  it('看不到房間時留在原畫面說明原因', async () => {
    const { read } = serveParty(raid);
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    serveNotifications(applied);
    const { router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await inPanel().findByText('這間房已關閉或不再公開。');
    expect(router.state.location.pathname).toBe('/');
  });

  it('從通知重開限流中的隊伍，沿用同房倒數並保留大廳的建隊操作', async () => {
    const { read } = serveParty(raid);
    read.mockImplementationOnce(() => limited());
    serveNotifications(applied);
    const { client, router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await inPanel().findByText('操作太頻繁，請稍後再試');
    await advance(5000);
    choose(/小莓果/);
    await inPanel().findByText('操作太頻繁，請稍後再試');
    expect(read).toHaveBeenCalledOnce();
    expect(client.getQueryData(['party', 'write-retry-at'])).toBeUndefined();
    expect(router.state.location.pathname).toBe('/');
    await advance(25000);
    choose(/小莓果/);
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('密碼房先要求輸入密碼', async () => {
    serveParty(raid, { password: '1234' });
    serveNotifications(applied);
    const { router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    expect(router.state.location.pathname).toBe('/');
    expect(closed()).toBe(true);
  });

  it('已經在這間房時只收起通知，不增加瀏覽紀錄', async () => {
    serveParty(raid);
    const { read } = serveNotifications(applied);
    const { router } = await open(path(raid.id));
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await waitFor(() => {
      expect(closed()).toBe(true);
      expect(read).toHaveBeenCalledOnce();
    });
    expect(router.history.length).toBe(1);
  });

  it('停在已關閉的房間時，點選同一間房的通知也只收起', async () => {
    serveParty({ ...raid, status: 'CLOSED', viewer: { ...raid.viewer, is_member: true } });
    serveNotifications(applied);
    await open(path(raid.id), '隊伍已關閉');
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await waitFor(() => {
      expect(closed()).toBe(true);
    });
    await badge('通知');
  });

  it('從一間房前往另一間房，返回時回到原本的房間', async () => {
    serveParty(raid);
    serveParty(dragon);
    serveNotifications(accepted);
    const { router } = await open(path(raid.id));
    await listed('未讀｜你的申請已通過｜龍王首推，會帶流程｜19:05');
    choose(/你的申請已通過/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path(dragon.id));
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path(raid.id));
    });
  });

  it.each(['同帳號', '已換人'])('連點兩則通知逐筆核對並標為已讀，第二筆開始時%s', async (phase) => {
    serveParty(raid);
    serveParty(dragon);
    const { read, state } = serveNotifications(applied, accepted);
    const mark = read.getMockImplementation();
    if (!mark) throw new Error('未設定單筆已讀回應');
    const first = pendingResponse();
    read.mockImplementationOnce(async (id, key) => {
      await first.promise;
      return mark(id, key);
    });
    const { client, router } = await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    choose(/小莓果/);
    choose(/你的申請已通過/);
    try {
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(path(dragon.id));
      });
      await advance(500);
      expect(read.mock.calls).toEqual([[applied.id, expect.stringMatching(KEY)]]);
      if (phase === '已換人') {
        server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
      }
    } finally {
      first.resolve(new HttpResponse());
    }
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(state.items[0]?.read_at).toBeTruthy();
    if (phase === '同帳號') {
      expect(read.mock.calls[1]).toEqual([accepted.id, expect.stringMatching(KEY)]);
      expect(read).toHaveBeenCalledTimes(2);
      expect(state.items[1]?.read_at).toBeTruthy();
    } else {
      expect(read).toHaveBeenCalledOnce();
      expect(state.items[1]?.read_at).toBeNull();
    }
  });

  it.each([
    { status: 429, action: '同一則' },
    { status: 503, action: '另一則' },
    { status: 429, action: '全部已讀' },
    { status: 503, action: '全部清除' },
  ])('第一筆收到 $status 和等待秒數，不送出排隊中的「$action」', async ({ status, action }) => {
    const room = serveParty(raid);
    const route = pendingResponse();
    room.read.mockImplementation(() => route.promise);
    serveParty(dragon);
    const { read, readAll, clear } = serveNotifications(applied, accepted);
    const first = pendingResponse();
    read.mockImplementationOnce(() => first.promise);
    const { client } = await open();
    await listed(
      '未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48',
      '未讀｜你的申請已通過｜龍王首推，會帶流程｜19:05',
    );
    await badge('通知22 則未讀');
    choose(/小莓果/);
    choose(
      action === '同一則' ? /小莓果/ : action === '另一則' ? /你的申請已通過/ : new RegExp(action),
    );
    try {
      await waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
        expect(client.isMutating()).toBe(2);
      });
      const response = status === 429 ? limited() : problem(503, 'SYSTEM_SHUTTING_DOWN');
      response.headers.set('Retry-After', '60');
      first.resolve(response);
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      expect(read).toHaveBeenCalledOnce();
      expect(readAll).not.toHaveBeenCalled();
      expect(clear).not.toHaveBeenCalled();
      await advance(61000);
      expect(read).toHaveBeenCalledOnce();
      expect(readAll).not.toHaveBeenCalled();
      expect(clear).not.toHaveBeenCalled();
    } finally {
      route.resolve(HttpResponse.json(raid));
    }
  });

  it('連續點選時只前往最後一則', async () => {
    const slow = serveParty(raid);
    const { promise, resolve } = pendingResponse();
    slow.read.mockImplementation(() => promise);
    serveParty(dragon);
    serveNotifications(applied, accepted);
    const { router } = await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    choose(/小莓果/);
    choose(/你的申請已通過/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path(dragon.id));
    });
    resolve(HttpResponse.json(raid));
    await advance(1000);
    expect(router.state.location.pathname).toBe(path(dragon.id));
  });

  it('等待期間收起通知後，不再前往房間', async () => {
    const slow = serveParty(raid);
    const { promise, resolve } = pendingResponse();
    slow.read.mockImplementation(() => promise);
    serveNotifications(applied);
    const { router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    fireEvent.click(bell());
    resolve(HttpResponse.json(raid));
    await advance(1000);
    expect(router.state.location.pathname).toBe('/');
  });

  it('公會通知只標為已讀', async () => {
    const { read } = serveNotifications(guild);
    const { router } = await open();
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    choose(/公會申請/);
    await listed('你的公會申請已通過｜白夜航線｜21:18');
    expect(read).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/');
    expect(closed()).toBe(false);
  });

  it('標為已讀失敗時不提示，未讀數仍以後端為準', async () => {
    const { read, count } = serveNotifications(guild);
    read.mockImplementationOnce(() => problem(404, 'MESSAGING_NOTIFICATION_NOT_FOUND'));
    await open();
    await listed('未讀｜你的公會申請已通過｜白夜航線｜21:18');
    count.mockClear();
    choose(/公會申請/);
    await waitFor(() => {
      expect(count).toHaveBeenCalledOnce();
    });
    await badge('通知11 則未讀');
    expect(inPanel().queryByRole('alert')).toBeNull();
    expect(rows()).toHaveLength(1);
  });

  it('離線時不送出，說明恢復連線後再試', async () => {
    const { read } = serveNotifications(applied);
    const { router } = await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    choose(/小莓果/);
    await inPanel().findByText('目前離線，恢復連線後就能繼續。');
    expect(read).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
    expect(inPanel().getByRole<HTMLButtonElement>('button', { name: '全部已讀' }).disabled).toBe(
      true,
    );
    expect(inPanel().getByRole<HTMLButtonElement>('button', { name: '全部清除' }).disabled).toBe(
      true,
    );
  });
});

describe('全部已讀與全部清除', () => {
  it('全部已讀後以後端的內容更新，沒有未讀時不能再按', async () => {
    const { readAll } = serveNotifications(applied, left);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48', '阿曜已離開隊伍｜23:10');
    choose(/全部已讀/);
    await listed('小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48', '阿曜已離開隊伍｜23:10');
    await badge('通知');
    expect(readAll.mock.calls).toEqual([[expect.stringMatching(KEY)]]);
    expect(inPanel().getByRole<HTMLButtonElement>('button', { name: '全部已讀' }).disabled).toBe(
      true,
    );
    expect(panel().contains(document.activeElement)).toBe(true);
  });

  it('全部清除不詢問，先標為已讀再清除，途中收到的通知保留', async () => {
    const { state, readAll, clear } = serveNotifications(applied, left);
    const order: string[] = [];
    readAll.mockImplementationOnce(() => {
      order.push('已讀');
      state.items = [accepted, ...state.items.map((item) => ({ ...item, read_at }))];
      return HttpResponse.json({ updated_count: 1 });
    });
    clear.mockImplementationOnce((query) => {
      order.push('清除 ' + query);
      state.items = state.items.filter((item) => !item.read_at);
      return new HttpResponse(null, { status: 204 });
    });
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    choose(/全部清除/);
    expect(screen.queryByRole('dialog')).toBeNull();
    await listed('未讀｜你的申請已通過｜龍王首推，會帶流程｜19:05');
    expect(order).toEqual(['已讀', '清除 status=read']);
    expect(clear.mock.calls[0]?.[1]).toMatch(KEY);
    expect(clear.mock.calls[0]?.[1]).not.toBe(readAll.mock.calls[0]?.[0]);
  });

  it('清除後沒有通知時顯示說明，焦點留在通知內', async () => {
    serveNotifications(applied);
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
    act(() => {
      inPanel().getByRole('button', { name: '全部清除' }).focus();
    });
    choose(/全部清除/);
    await inPanel().findByText('目前沒有通知');
    expect(inPanel().queryByRole('button', { name: '全部清除' })).toBeNull();
    expect(panel().contains(document.activeElement)).toBe(true);
    await badge('通知');
  });

  it('送出期間停用，失敗時說明原因並保留清單，重送沿用同一把鍵', async () => {
    const { readAll, clear } = serveNotifications(applied);
    const { promise, resolve } = pendingResponse();
    readAll.mockImplementationOnce(() => promise);
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
      expect(inPanel().getByRole<HTMLButtonElement>('button', { name: '全部已讀' }).disabled).toBe(
        false,
      );
    });
    choose(/全部已讀/);
    for (const name of ['全部已讀', '全部清除'])
      expect(inPanel().getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    resolve(problem(503, 'SYSTEM_SHUTTING_DOWN'));
    await inPanel().findByText('伺服器正在更新，請稍後再試');
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/全部已讀/);
    await listed('小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    expect(readAll).toHaveBeenCalledTimes(2);
    expect(readAll.mock.calls[1]).toEqual(readAll.mock.calls[0]);
    expect(clear).not.toHaveBeenCalled();
  });

  it('標為已讀失敗時不清除，再按一次才清除', async () => {
    const { readAll, clear } = serveNotifications(applied);
    readAll.mockImplementationOnce(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
    choose(/全部清除/);
    await inPanel().findByText('伺服器發生錯誤，請稍後再試');
    expect(clear).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(1);
    choose(/全部清除/);
    await inPanel().findByText('目前沒有通知');
    expect(readAll).toHaveBeenCalledTimes(2);
    expect(readAll.mock.calls[1]).toEqual(readAll.mock.calls[0]);
    expect(clear).toHaveBeenCalledOnce();
  });

  it('清除失敗時保留已讀的清單並說明，再按一次會重新執行', async () => {
    const { clear } = serveNotifications(applied);
    clear.mockImplementationOnce(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/全部清除/);
    await inPanel().findByText('伺服器發生錯誤，請稍後再試');
    await listed('小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/全部清除/);
    await inPanel().findByText('目前沒有通知');
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('太頻繁時倒數後才能再按', async () => {
    const { readAll } = serveNotifications(applied);
    readAll.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 3));
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
    choose(/全部已讀/);
    await inPanel().findByText('操作太頻繁，請稍後再試');
    expect(
      inPanel().getByRole<HTMLButtonElement>('button', { name: '3 秒後可重試' }).disabled,
    ).toBe(true);
    expect(inPanel().queryByRole('button', { name: '全部清除' })).toBeNull();
    await advance(3000);
    choose(/全部已讀/);
    await listed('小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
  });

  it('清單都不認得但後端仍有未讀時，可以全部已讀', async () => {
    serveNotifications(notice(8, 'chat.mentioned' as never));
    await open();
    await inPanel().findByText('目前沒有通知');
    await badge('通知11 則未讀');
    choose(/全部已讀/);
    await badge('通知');
    expect(inPanel().queryByRole('button', { name: '全部已讀' })).toBeNull();
  });
});

describe('未登入', () => {
  it('可以從通知登入，登入後保持展開並顯示清單，仍可按 Esc 收起', async () => {
    signedOut();
    serveNotifications(applied);
    await open();
    await inPanel().findByText('登入或建立訪客後，就能收到通知。');
    const login = inPanel().getByRole('button', { name: '登入' });
    login.focus();
    fireEvent.click(login);
    const quick = screen.getByRole('dialog', { name: '快速登入' });
    fireEvent.pointerDown(quick);
    act(() => {
      dialog('快速登入').getByRole('button', { name: '取消' }).focus();
    });
    pressEscape();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(closed()).toBe(false);
    server.use(
      http.get(base + '/me', () => HttpResponse.json(member)),
      http.get(base + '/me/characters', () =>
        HttpResponse.json({ items: [roles.hoshino], next_cursor: null }),
      ),
    );
    act(() => {
      emitSessionEvent('changed');
    });
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    fireEvent.click(dialog('身分已變更').getByRole('button', { name: '關閉' }));
    pressEscape();
    expect(closed()).toBe(true);
  });
});

describe('和閒置確認同時出現', () => {
  it('確認視窗疊在通知上面，處理後通知仍展開，已讀不影響確認', async () => {
    const { confirm } = serveParty({
      ...raid,
      status: 'HIDDEN',
      hidden_reason: 'IDLE',
      viewer: { ...raid.viewer, is_member: true },
    });
    const { state } = serveNotifications(applied);
    await open();
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    const warning = { ...idleNotice(raid.id, 'WARNED'), read_at };
    state.items = [warning, applied];
    arrive(warning);
    await screen.findByRole('dialog', { name: '你還在隊伍裡嗎？' });
    const prompt = dialog('你還在隊伍裡嗎？');
    fireEvent.pointerDown(prompt.getByRole('button', { name: '我還在' }));
    act(() => {
      prompt.getByRole('button', { name: '我還在' }).focus();
    });
    fireEvent.click(prompt.getByRole('button', { name: '我還在' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(confirm).toHaveBeenCalledOnce();
    await listed(
      '太久沒有動靜，房間已暫時隱藏｜20:50',
      '未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48',
    );
  });
});

it('按「稍後」後全部清除，重新整理不再詢問是否還在', async () => {
  const { read } = serveParty({
    ...raid,
    status: 'HIDDEN',
    hidden_reason: 'IDLE',
    viewer: { ...raid.viewer, is_member: true },
  });
  serveNotifications(idleNotice(raid.id, 'WARNED'));
  const { unmount } = await openApp();
  await screen.findByRole('dialog', { name: '你還在隊伍裡嗎？' });
  fireEvent.click(dialog('你還在隊伍裡嗎？').getByRole('button', { name: '稍後' }));
  fireEvent.click(bell());
  await waitFor(() => {
    expect(rows()).toHaveLength(1);
  });
  choose(/全部清除/);
  await inPanel().findByText('目前沒有通知');
  unmount();
  read.mockClear();
  await openApp();
  await screen.findByRole('button', { name: /炎魔速刷/ });
  await advance(1000);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

describe('手機的通知分頁', () => {
  beforeEach(() => {
    setWidth(390);
  });

  it('分頁顯示未讀數，選取後取代主畫面，頂列沒有鈴鐺', async () => {
    serveNotifications(applied, left);
    await openApp();
    await waitFor(() => {
      expect(tab().textContent).toBe('11 則未讀通知');
    });
    expect(within(screen.getByRole('banner')).queryByRole('button', { name: /通知/ })).toBeNull();
    expect(closed()).toBe(true);
    fireEvent.click(tab());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48', '阿曜已離開隊伍｜23:10');
    expect(inPanel().getByRole('heading', { level: 2 }).textContent).toBe('通知中心');
    expect(tab().getAttribute('aria-current')).toBe('page');
    fireEvent.click(nav().getByRole('button', { name: '房間' }));
    expect(closed()).toBe(true);
    expect(tab().getAttribute('aria-current')).toBeNull();
  });

  it('點選後進入房間並離開通知分頁', async () => {
    serveParty(raid);
    const { read } = serveNotifications(applied);
    const { router } = await openApp();
    fireEvent.click(tab());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(router.state.location.pathname).toBe(path(raid.id));
    expect(closed()).toBe(true);
    expect(nav().getByRole('button', { name: '房間' }).getAttribute('aria-current')).toBe('page');
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
  });

  it('預覽房間時改看通知再進房，返回時直接回到大廳', async () => {
    serveParty(raid);
    serveNotifications(applied);
    const { router } = await openApp();
    fireEvent.click(await screen.findByRole('button', { name: /炎魔速刷/ }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    fireEvent.click(tab());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path(raid.id));
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(router.state.location.state.partyPreview).toBeUndefined();
  });

  it('房間已關閉時留在通知分頁說明', async () => {
    serveParty({ ...raid, status: 'CLOSED', viewer: { ...raid.viewer, is_member: true } });
    serveNotifications(applied);
    await openApp();
    fireEvent.click(tab());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    choose(/小莓果/);
    await inPanel().findByText('這間房已關閉。');
    expect(tab().getAttribute('aria-current')).toBe('page');
  });

  it('轉成桌機寬度後改由頂列展開', async () => {
    serveNotifications(applied);
    await openApp();
    fireEvent.click(tab());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    setWidth(1280);
    expect(closed()).toBe(true);
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
    fireEvent.click(bell());
    await listed('未讀｜小莓果申請加入隊伍｜炎魔速刷，缺一主教｜20:48');
    expect(inPanel().getByRole('heading', { level: 2 }).textContent).toBe('通知');
  });
});
