import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { components } from '../contract/openapi.gen';
import {
  base,
  guest,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { party, serveParty } from '../features/party/fixtures';
import { advance, button, openApp } from '../mocks/app';
import { FakeSocket } from '../mocks/fake-socket';
import { server } from '../mocks/server';
import { notifySessionChanged } from '../shared/api';

type Schemas = components['schemas'];
type Booking = Schemas['PartyGuildScheduleItem'];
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
const home = '/guilds/' + guild.id;
const path = home + '?view=calendar';
const detail = party(2, { scope: 'GUILD', guild_id: guild.id, title: '週末炎魔團' });
const empty = { items: [], next_cursor: null };

function booking(scheduled_at: string, target_name: string, role = roles.hoshino): Booking {
  return {
    boss_id: null,
    character_id: role.id,
    character_name: role.name,
    player_code: role.player_code,
    party_id: detail.id,
    scheduled_at,
    target_name,
  };
}
const today = booking('2026-12-16T13:00:00Z', '闇黑龍王');
const friday = booking('2026-12-18T12:30:00Z', '殘暴炎魔');
const nextMonday = booking('2026-12-21T12:00:00Z', '拉圖斯');
const page = (...items: Booking[]) => HttpResponse.json({ items, next_cursor: null });

function serve(items: Booking[] = [today, friday], { joined = true } = {}) {
  const { state: identity, list: characters } = serveMember();
  const state = { joined, role: 'MEMBER' as Schemas['GuildRole'] };
  const read = vi.fn<() => Reply>(() => page(...items));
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
        items: state.joined
          ? [{ ...guild, my_role: state.role, joined_at: '2026-07-01T08:00:00Z' }]
          : [],
        next_cursor: null,
      } satisfies Schemas['PageGuildMyGuildItem']),
    ),
    http.get(base + home + '/announcements', () => HttpResponse.json(empty)),
    http.get(base + home + '/me/calendar', read),
  );
  return { identity, characters, state, read };
}

function emit(type: string, data: object, room = 'guild:' + guild.id) {
  act(() => {
    FakeSocket.last.accept();
    FakeSocket.last.emit(type, data, room);
  });
}

const main = () => within(screen.getByRole('main'));
const title = () => screen.findByRole('heading', { name: '公會行事曆' });
const day = (month: number, date: number) =>
  main().getByRole('button', { name: new RegExp(`${String(month)} 月 ?${String(date)} ?日`) });
/** 畫面上每一天的標題與場次。 */
const agenda = () =>
  main()
    .queryAllByRole('list')
    .map((list) => [
      list.getAttribute('aria-label'),
      ...within(list)
        .getAllByRole('button')
        .map(({ textContent }) => textContent),
    ]);

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // 臺灣時間 2026-12-16（三）17:00。
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-16T09:00:00Z') });
});
afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('成員從分頁開啟，依日期列出本人的預約，按場次進入房間', async () => {
  serve();
  serveParty(detail);
  const { router } = await openApp(home);
  const nav = within(await screen.findByRole('navigation', { name: '公會功能' }));
  fireEvent.click(nav.getByRole('link', { name: '公會行事曆' }));
  await title();
  await waitFor(() => {
    expect(agenda()).toEqual([
      ['今天 · 12/16（三）', '闇黑龍王星野凜 · 主教21:00'],
      ['12/18（五）', '殘暴炎魔星野凜 · 主教20:30'],
    ]);
  });
  expect(main().getByRole('heading', { name: '今天 · 12/16（三）' })).toBeTruthy();
  expect(main().getByText('2026 年 12 月')).toBeTruthy();
  const week = within(main().getByRole('group', { name: '本週' })).getAllByRole<HTMLButtonElement>(
    'button',
  );
  expect(week.map(({ textContent }) => textContent)).toEqual([
    '星期一12 月 14 日',
    '星期二12 月 15 日',
    '星期三12 月 16 日有預約',
    '星期四12 月 17 日',
    '星期五12 月 18 日有預約',
    '星期六12 月 19 日',
    '星期日12 月 20 日',
  ]);
  expect(week.map(({ disabled }) => disabled)).toEqual([
    true,
    true,
    false,
    false,
    false,
    false,
    false,
  ]);
  expect(week.map((item) => item.getAttribute('aria-current'))).toEqual([
    null,
    null,
    'date',
    null,
    null,
    null,
    null,
  ]);
  fireEvent.click(button(/殘暴炎魔/));
  await screen.findByRole('heading', { name: detail.title });
  expect(router.state.location.pathname).toBe('/parties/' + detail.id);
});

it('同一場有本人兩個角色時各列一張，寫出各自的職業', async () => {
  serve([today, booking(today.scheduled_at, today.target_name, roles.aoi)]);
  await openApp(path);
  await waitFor(() => {
    expect(agenda()).toEqual([
      ['今天 · 12/16（三）', '闇黑龍王星野凜 · 主教21:00', '闇黑龍王青嵐 · 英雄21:00'],
    ]);
  });
});

it('按日期只列那一天，沒有預約時說明，再按一次恢復整週', async () => {
  serve();
  await openApp(path);
  await title();
  await waitFor(() => {
    expect(agenda()).toHaveLength(2);
  });
  fireEvent.click(day(12, 18));
  expect(day(12, 18).getAttribute('aria-pressed')).toBe('true');
  expect(agenda().map(([heading]) => heading)).toEqual(['12/18（五）']);
  fireEvent.click(day(12, 17));
  expect(agenda()).toEqual([]);
  expect(main().getByText('這天沒有 BOSS 預約。')).toBeTruthy();
  fireEvent.click(day(12, 17));
  expect(day(12, 17).getAttribute('aria-pressed')).toBe('false');
  expect(agenda()).toHaveLength(2);
});

it('切換到下週再回來，換週時取消選取的日期，跨年時列出兩個月份', async () => {
  vi.setSystemTime(new Date('2026-12-22T04:00:00Z'));
  serve([booking('2026-12-25T13:00:00Z', '殘暴炎魔'), booking('2027-01-03T15:59:00Z', '拉圖斯')]);
  await openApp(path);
  await title();
  await waitFor(() => {
    expect(agenda().map(([heading]) => heading)).toEqual(['12/25（五）']);
  });
  expect(screen.queryByRole('button', { name: '上一週' })).toBeNull();
  fireEvent.click(day(12, 25));
  fireEvent.click(button('下一週'));
  expect(main().getByText('2026 年 12 月–2027 年 1 月')).toBeTruthy();
  expect(main().getByRole('group', { name: '下週' })).toBeTruthy();
  expect(agenda()).toEqual([['1/3（日）', '拉圖斯星野凜 · 主教23:59']]);
  expect(screen.queryByRole('button', { name: '下一週' })).toBeNull();
  fireEvent.click(button('上一週'));
  expect(day(12, 25).getAttribute('aria-pressed')).toBe('false');
  expect(agenda().map(([heading]) => heading)).toEqual(['12/25（五）']);
});

it('按鈕換週後，焦點移到另一個方向的按鈕', async () => {
  serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  for (const [from, to] of [
    ['下一週', '上一週'],
    ['上一週', '下一週'],
  ] as const) {
    button(from).focus();
    fireEvent.click(button(from));
    expect(document.activeElement).toBe(button(to));
  }
});

it('第一次顯示與重讀後換週時不移動焦點', async () => {
  const { read } = serve([nextMonday]);
  await openApp(path);
  await screen.findByText('拉圖斯');
  expect(document.activeElement).toBe(document.body);
  const tab = screen.getByRole('link', { name: '公會行事曆' });
  tab.focus();
  await advance(5000);
  read.mockImplementation(() => page(today));
  emit('parties.changed', { party_id: detail.id, revision: 3 });
  await screen.findByText('闇黑龍王');
  expect(main().getByRole('group', { name: '本週' })).toBeTruthy();
  expect(document.activeElement).toBe(tab);
});

it('同一年跨月時列出兩個月份，不重複年份', async () => {
  vi.setSystemTime(new Date('2026-12-01T04:00:00Z'));
  serve([booking('2026-12-01T13:00:00Z', '殘暴炎魔')]);
  await openApp(path);
  await screen.findByText('殘暴炎魔');
  expect(main().getByText('2026 年 11 月–12 月')).toBeTruthy();
});

it('週日打開而本週沒有預約時直接顯示下週，時刻依臺灣時間', async () => {
  vi.setSystemTime(new Date('2027-01-03T04:00:00Z'));
  serve([booking('2027-01-03T16:05:00Z', '殘暴炎魔')]);
  await openApp(path);
  await waitFor(() => {
    expect(agenda()).toEqual([['1/4（一）', '殘暴炎魔星野凜 · 主教00:05']]);
  });
  fireEvent.click(button('上一週'));
  expect(main().getByText('本週沒有 BOSS 預約。')).toBeTruthy();
});

it('兩週都沒有預約時顯示本週，切到下週也說明', async () => {
  serve([]);
  await openApp(path);
  await screen.findByText('本週沒有 BOSS 預約。');
  fireEvent.click(button('下一週'));
  expect(main().getByText('下週沒有 BOSS 預約。')).toBeTruthy();
});

it('讀取失敗時說明原因，不說成沒有預約，重試後才顯示', async () => {
  const { read } = serve();
  read.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
  await openApp(path);
  const retry = await screen.findByRole('button', { name: '重試' });
  expect(main().queryByText(/沒有 BOSS 預約/)).toBeNull();
  expect(main().queryByRole('group', { name: '本週' })).toBeNull();
  fireEvent.click(retry);
  await screen.findByText('闇黑龍王');
});

it('要求等待時收起場次並倒數，離開再回來仍要等到期限', async () => {
  const { read } = serve();
  const { router } = await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  read.mockImplementation(() => limited('REQUEST_RATE_LIMITED', 600));
  emit('parties.changed', { party_id: detail.id, revision: 3 });
  await screen.findByRole('button', { name: /秒後可重試/ });
  expect(screen.queryByText('闇黑龍王')).toBeNull();
  const before = read.mock.calls.length;
  await act(() => router.navigate({ to: '/' }));
  await advance(360_000);
  await act(() => router.navigate({ to: path as never }));
  const retry = await screen.findByRole<HTMLButtonElement>('button', {
    name: /^2\d\d 秒後可重試$/,
  });
  expect(retry.disabled).toBe(true);
  expect(read).toHaveBeenCalledTimes(before);
});

it('讀不到角色清單時照常顯示，不是目前角色的場次只寫名稱', async () => {
  const { characters } = serve([today, booking(today.scheduled_at, today.target_name, roles.aoi)]);
  characters.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
  await openApp(path);
  await waitFor(() => {
    expect(agenda()).toEqual([
      ['今天 · 12/16（三）', '闇黑龍王星野凜 · 主教21:00', '闇黑龍王青嵐21:00'],
    ]);
  });
});

it('讀不到職業時只寫角色名稱，不顯示編號', async () => {
  serve([today]);
  server.use(
    http.get(base + '/catalog/job-classes', () => problem(400, 'REQUEST_VALIDATION_FAILED')),
  );
  await openApp(path);
  await waitFor(() => {
    expect(agenda()).toEqual([['今天 · 12/16（三）', '闇黑龍王星野凜21:00']]);
  });
});

it('本會的隊伍有變動才重讀，不受公開房間影響', async () => {
  const { read } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  const before = read.mock.calls.length;
  read.mockImplementation(() => page(nextMonday));
  emit('parties.changed', { party_id: detail.id, revision: 3 }, 'parties:public');
  await advance(5000);
  expect(read).toHaveBeenCalledTimes(before);
  emit('parties.changed', { party_id: detail.id, revision: 3 });
  await screen.findByText('拉圖斯');
  expect(screen.queryByText('闇黑龍王')).toBeNull();
});

it('訂閱公會成功後補讀，涵蓋開啟後到訂閱完成之間的變動', async () => {
  const { read } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  act(() => {
    FakeSocket.last.accept();
  });
  await advance(5000);
  const before = read.mock.calls.length;
  read.mockImplementation(() => page(nextMonday));
  const room = 'guild:' + guild.id;
  const asked = FakeSocket.last.sent.filter(
    (frame) => frame.op === 'subscribe' && frame.room === room,
  );
  expect(asked).not.toHaveLength(0);
  expect(screen.getByText('闇黑龍王')).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(before);
  act(() => {
    for (const { ref } of asked) FakeSocket.last.receive({ op: 'ack', ref, room });
  });
  await screen.findByText('拉圖斯');
  expect(screen.queryByText('闇黑龍王')).toBeNull();
});

it('角色改名時重讀，顯示新名稱', async () => {
  const { identity, read } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  read.mockImplementation(() => page({ ...today, character_name: '星野澪' }));
  emit(
    'character.updated',
    { character_id: roles.hoshino.id },
    'account:' + identity.me.account.id,
  );
  await waitFor(() => {
    expect(agenda()).toEqual([['今天 · 12/16（三）', '闇黑龍王星野澪 · 主教21:00']]);
  });
});

it('切回前景時收起且不讀取，確認仍是成員後重讀，保留選取的日期', async () => {
  const { read, state } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  fireEvent.click(day(12, 18));
  const before = read.mock.calls.length;
  const gate = pendingResponse();
  server.use(http.get(base + '/me/guilds', () => gate.promise, { once: true }));
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await advance(5000);
  expect(screen.queryByRole('heading', { name: '公會行事曆' })).toBeNull();
  expect(screen.queryByText('殘暴炎魔')).toBeNull();
  expect(read).toHaveBeenCalledTimes(before);
  gate.resolve(
    HttpResponse.json({
      items: [{ ...guild, my_role: state.role, joined_at: '2026-07-01T08:00:00Z' }],
      next_cursor: null,
    }),
  );
  await screen.findByText('殘暴炎魔');
  expect(read.mock.calls.length).toBeGreaterThan(before);
  expect(agenda().map(([heading]) => heading)).toEqual(['12/18（五）']);
});

it('隔天切回前景時依新的日期重讀，選取的日子已經過去就恢復整週', async () => {
  const { read } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  fireEvent.click(day(12, 16));
  expect(agenda().map(([heading]) => heading)).toEqual(['今天 · 12/16（三）']);
  // 臺灣時間 12/17 00:00。
  vi.setSystemTime(new Date('2026-12-16T16:00:00Z'));
  read.mockImplementation(() => page(friday));
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => {
    expect(day(12, 17).getAttribute('aria-current')).toBe('date');
  });
  expect(agenda().map(([heading]) => heading)).toEqual(['12/18（五）']);
  expect(day(12, 16).getAttribute('aria-pressed')).toBe('false');
});

it.each(['匿名', '訪客', '未加入會員'])('%s直接開啟時回到公會介紹，不讀取行事曆', async (who) => {
  const { read } = serve([today], { joined: false });
  if (who !== '未加入會員')
    server.use(
      http.get(base + '/me', () =>
        who === '匿名' ? problem(401, 'ACCESS_SESSION_REQUIRED') : HttpResponse.json(guest),
      ),
    );
  const { router } = await openApp(path);
  await screen.findByText('一起練等');
  await waitFor(() => {
    expect(router.state.location.search).not.toHaveProperty('view');
  });
  expect(screen.queryByRole('link', { name: '公會行事曆' })).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

it('被移出公會時立即收起，移出前送出的讀取晚到也不顯示', async () => {
  const { read, state } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  const late = pendingResponse();
  read.mockImplementation(() => late.promise);
  const before = read.mock.calls.length;
  emit('parties.changed', { party_id: detail.id, revision: 3 });
  await waitFor(() => {
    expect(read.mock.calls.length).toBeGreaterThan(before);
  });
  state.joined = false;
  emit('subscription.revoked', { room: 'guild:' + guild.id }, 'account:1');
  expect(screen.queryByText('闇黑龍王')).toBeNull();
  late.resolve(page(today));
  await screen.findByText('一起練等');
  expect(screen.queryByText('闇黑龍王')).toBeNull();
});

it('讀取遭拒時收起，確認仍是成員後重讀', async () => {
  const { read } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  read.mockImplementationOnce(() => problem(404, 'GUILD_NOT_FOUND'));
  read.mockImplementation(() => page(nextMonday));
  emit('parties.changed', { party_id: detail.id, revision: 3 });
  await screen.findByText('拉圖斯');
  expect(screen.queryByText('闇黑龍王')).toBeNull();
});

it.each<[string, Schemas['GuildRole'], Schemas['GuildRole']]>([
  ['升為幹部', 'MEMBER', 'OFFICER'],
  ['降為成員', 'OFFICER', 'MEMBER'],
])('%s時收起後重讀', async (_, before, after) => {
  const { identity, read, state } = serve();
  state.role = before;
  await openApp(path);
  await screen.findByText('闇黑龍王');
  await advance(5000);
  read.mockImplementation(() => page(nextMonday));
  state.role = after;
  emit('guild.member_role_changed', {
    guild_id: guild.id,
    account_id: identity.me.account.id,
    role: after,
  });
  expect(screen.queryByText('闇黑龍王')).toBeNull();
  await screen.findByText('拉圖斯');
});

it('換成同公會的另一個帳號時，不顯示原帳號的場次，改讀自己的', async () => {
  const { identity, read } = serve();
  await openApp(path);
  await screen.findByText('闇黑龍王');
  const next = pendingResponse();
  read.mockImplementation(() => next.promise);
  const before = read.mock.calls.length;
  identity.me = {
    ...identity.me,
    account: { ...identity.me.account, id: otherAccount.account.id },
  };
  act(() => {
    notifySessionChanged();
  });
  await waitFor(() => {
    expect(read.mock.calls.length).toBeGreaterThan(before);
  });
  expect(screen.queryByText('闇黑龍王')).toBeNull();
  next.resolve(page(nextMonday));
  await screen.findByText('拉圖斯');
  expect(screen.queryByText('闇黑龍王')).toBeNull();
});
