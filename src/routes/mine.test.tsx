import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../contract/openapi.gen';
import { server } from '../mocks/server';
import { advance, button, dialog, openApp, setWidth } from '../mocks/app';
import { FakeSocket } from '../mocks/fake-socket';
import {
  base,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import {
  idleNotice,
  maps,
  party,
  raidTargets,
  room,
  seated,
  serveParty,
  slot,
} from '../features/party/fixtures';
import { notifySessionChanged } from '../shared/api';
import './-community';

type Schemas = components['schemas'];
type Room = Schemas['PartySummaryResponse'];
type Application = Schemas['PartyMyApplicationResponse'];
type Item = Schemas['PartyHistoryItem'];
type Reply = Response | Promise<Response>;

const { hoshino, aoi } = roles;
const KEY = /^[0-9a-f-]{36}$/;

const boss = room(1, '炎魔速刷，缺一主教', {
  requires_approval: true,
  member_count: 5,
  created_at: '2026-12-28T12:00:00Z',
});
const training = room(2, '菇菇練等，歡迎新手', {
  type: 'TRAINING',
  status: 'HIDDEN',
  target_name: '大菇菇',
  channel: '16',
  member_count: 3,
});
const planned = room(3, '龍王首推，會帶流程', {
  target_name: '闇黑龍王',
  timing: 'SCHEDULED',
  scheduled_at: '2026-12-28T13:30:00Z',
});
const ended = room(4, '鐘王雙場，打完收工', { target_name: '拉圖斯', status: 'CLOSED' });

function application(
  number: number,
  target: Room,
  character: Pick<typeof hoshino, 'id'> = hoshino,
): Application {
  return {
    id: `01a23ecd-4444-7000-8000-${String(number).padStart(12, '0')}`,
    party_id: target.id,
    character_id: character.id,
    preferred_slot_id: null,
    status: 'PENDING',
    created_at: '2026-12-28T12:40:00Z',
    decided_at: null,
    party: target,
  };
}
const first = application(
  1,
  room(5, '拉圖斯練手，缺補師', { target_name: '拉圖斯', scheduled_at: '2026-12-28T13:00:00Z' }),
);
const second = application(
  2,
  room(6, '天空組隊，解每日', { type: 'GROUP', target_name: '天空之城組隊任務' }),
  aoi,
);

function record(target: Room, joined_at: string, overrides: Partial<Item> = {}): Item {
  return {
    party_id: target.id,
    title: target.title,
    kind: target.kind,
    type: target.type,
    joined_at,
    role: 'MEMBER',
    status: 'JOINED',
    member_count: 5,
    ...overrides,
  };
}

/** 本人的隊伍、待審申請與參與紀錄。每個端點都可以改成失敗。 */
function serveMine({
  rooms = [],
  applications = [],
  history = [],
}: { rooms?: Room[]; applications?: Application[]; history?: Item[] } = {}) {
  const state = { rooms, applications, history };
  const page = (items: unknown[], next_cursor: string | null = null) =>
    HttpResponse.json({ items, next_cursor, total: items.length });
  const readRooms = vi.fn<() => Reply>(() => page(state.rooms));
  const readApplications = vi.fn<() => Reply>(() => page(state.applications));
  const readHistory = vi.fn<(cursor: string | null) => Reply>(() => page(state.history));
  const withdraw = vi.fn<(partyId: string, id: string, key: string | null) => Reply>((_, id) => {
    state.applications = state.applications.filter((item) => item.id !== id);
    return new HttpResponse(null, { status: 204 });
  });
  server.use(
    http.get(base + '/parties', ({ request }) =>
      new URL(request.url).searchParams.has('mine') ? readRooms() : page([]),
    ),
    http.get(base + '/me/applications', () => readApplications()),
    http.get(base + '/me/party-history', ({ request }) =>
      readHistory(new URL(request.url).searchParams.get('cursor')),
    ),
    http.delete(base + '/parties/:partyId/applications/:id', ({ params, request }) =>
      withdraw(String(params.partyId), String(params.id), request.headers.get('Idempotency-Key')),
    ),
  );
  return { state, page, readRooms, readApplications, readHistory, withdraw };
}

const main = () => within(screen.getByRole('main'));
const tab = (name: RegExp) =>
  within(screen.getByRole('navigation', { name: '隊伍分頁' })).getByRole('button', { name });
const section = (name: string) =>
  within(screen.getByRole('navigation', { name: '主要導覽' })).getByRole('button', { name });

/** 主畫面每一段的標題與內容，不含頭像等裝飾。 */
function groups() {
  return main()
    .getAllByRole('heading', { level: 3 })
    .map((heading) => [
      heading.textContent,
      ...within(screen.getByRole('list', { name: heading.textContent }))
        .getAllByRole('listitem')
        .map((item) => {
          const copy = item.cloneNode(true) as HTMLElement;
          copy.querySelectorAll('[aria-hidden]').forEach((decoration) => {
            decoration.remove();
          });
          return copy.textContent;
        }),
    ]);
}

/** 等自動重試用完。每次送出後要等到回應，才會排定下一次重試，因此分段推進時間。 */
async function failure() {
  for (let step = 0; step < 40 && !main().queryByRole('alert'); step += 1) await advance(500);
  return main().getByRole('alert').textContent;
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    now: new Date('2026-12-28T12:50:00Z'),
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  serveMember();
});
afterEach(() => {
  vi.restoreAllMocks();
  // 離線的案例結束後，查詢要恢復讀取。
  window.dispatchEvent(new Event('online'));
  vi.useRealTimers();
  setWidth(1024);
});

describe('導覽與分頁', () => {
  it('從大廳開啟隊伍，再按房間回到大廳', async () => {
    serveMine({ rooms: [boss] });
    const { router } = await openApp('/');
    await screen.findByRole('heading', { name: '所有房間' });
    expect(section('房間').getAttribute('aria-current')).toBe('page');
    fireEvent.click(section('隊伍'));
    expect(await main().findByRole('heading', { name: '隊伍' })).toBeTruthy();
    expect(router.state.location.href).toBe('/me/parties');
    expect(section('隊伍').getAttribute('aria-current')).toBe('page');
    expect(section('房間').getAttribute('aria-current')).toBeNull();
    fireEvent.click(section('房間'));
    expect(await screen.findByRole('heading', { name: '所有房間' })).toBeTruthy();
    expect(router.state.location.href).toBe('/');
  });

  it('只有隊伍與申請有自己的網址，上一層仍是找不到頁面', async () => {
    serveMine({ rooms: [boss] });
    await openApp('/me');
    expect(await screen.findByRole('heading', { name: '找不到這個頁面' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: '隊伍分頁' })).toBeNull();
  });

  it('在房間頁按隊伍會離開房間頁，標示改為隊伍', async () => {
    serveMine({ rooms: [boss] });
    serveParty(party(1));
    const { router } = await openApp('/parties/' + boss.id);
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(section('房間').getAttribute('aria-current')).toBe('page');
    fireEvent.click(section('隊伍'));
    await main().findByRole('heading', { name: '即時隊伍' });
    expect(router.state.location.href).toBe('/me/parties');
  });

  it('手機從聊天返回時留在原本的分頁，已經顯示時再按才回到我的隊伍', async () => {
    setWidth(390);
    serveMine({ applications: [first] });
    const { router } = await openApp('/me/applications');
    await main().findByText('拉圖斯練手，缺補師');
    fireEvent.click(section('聊天'));
    expect(section('聊天').getAttribute('aria-current')).toBe('page');
    expect(section('隊伍').getAttribute('aria-current')).toBeNull();
    fireEvent.click(section('隊伍'));
    expect(section('隊伍').getAttribute('aria-current')).toBe('page');
    expect(router.state.location.href).toBe('/me/applications');
    fireEvent.click(section('隊伍'));
    await main().findByText('你還沒有加入隊伍。');
    expect(router.state.location.href).toBe('/me/parties');
  });

  it('手機從聊天按房間時離開隊伍，回到大廳', async () => {
    setWidth(390);
    serveMine();
    const { router } = await openApp('/me/parties');
    fireEvent.click(section('聊天'));
    fireEvent.click(section('房間'));
    expect(await screen.findByRole('heading', { name: '所有房間' })).toBeTruthy();
    expect(router.state.location.href).toBe('/');
  });

  it('切換分頁時網址跟著改變，件數只在分頁上，焦點留在按下的分頁', async () => {
    serveMine({ applications: [first, second], history: [record(boss, '2026-12-28T12:18:00Z')] });
    const { router } = await openApp('/me/parties');
    await waitFor(() => {
      expect(tab(/我的申請/).textContent).toBe('我的申請 2');
    });
    expect(tab(/我的隊伍/).getAttribute('aria-current')).toBe('page');
    expect(section('隊伍').textContent).toBe('隊伍');
    tab(/我的申請/).focus();
    fireEvent.click(tab(/我的申請/));
    await main().findByText('拉圖斯練手，缺補師');
    expect(router.state.location.href).toBe('/me/applications');
    expect(tab(/我的申請/).getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(tab(/我的申請/));
    fireEvent.click(tab(/參與紀錄/));
    await main().findByRole('heading', { name: '今天' });
    expect(router.state.location.href).toBe('/me/parties?view=history');
    fireEvent.click(tab(/我的隊伍/));
    await main().findByText('你還沒有加入隊伍。');
    expect(router.state.location.href).toBe('/me/parties');
  });

  it('不認得的分頁當成我的隊伍', async () => {
    serveMine({ rooms: [boss] });
    await openApp('/me/parties?view=abc');
    await main().findByRole('heading', { name: '即時隊伍' });
    expect(tab(/我的隊伍/).getAttribute('aria-current')).toBe('page');
  });
});

describe('我的隊伍', () => {
  it('分成即時、預約與最近關閉，隱藏中的房間標示閒置', async () => {
    serveMine({ rooms: [planned, boss, ended, training] });
    await openApp('/me/parties');
    await main().findByRole('heading', { name: '即時隊伍' });
    const list = groups();
    expect(list.map(([title, ...items]) => [title, items.length])).toEqual([
      ['即時隊伍', 2],
      ['預約隊伍', 1],
      ['最近關閉', 1],
    ]);
    expect(list[0]?.[1]).toContain('炎魔速刷，缺一主教');
    expect(list[0]?.[1]).toContain('需審核');
    expect(list[0]?.[2]).toContain('菇菇練等，歡迎新手');
    expect(list[0]?.[2]).toContain('閒置');
    expect(list[0]?.[2]).not.toContain('開放');
    expect(list[0]?.[2]).toContain('16 頻');
    expect(list[1]?.[1]).toContain('今天 21:30');
    expect(list[2]).toEqual(['最近關閉', '鐘王雙場，打完收工拉圖斯']);
  });

  it('沒有房間的分組不顯示', async () => {
    serveMine({ rooms: [planned] });
    await openApp('/me/parties');
    await main().findByRole('heading', { name: '預約隊伍' });
    expect(groups().map(([title]) => title)).toEqual(['預約隊伍']);
  });

  it('沒有加入隊伍時說明，並可以回到大廳', async () => {
    serveMine();
    const { router } = await openApp('/me/parties');
    await main().findByText('你還沒有加入隊伍。');
    fireEvent.click(main().getByRole('button', { name: '回到大廳' }));
    expect(await screen.findByRole('heading', { name: '所有房間' })).toBeTruthy();
    expect(router.state.location.href).toBe('/');
  });

  it('按房間卡進入房間，返回時回到我的隊伍', async () => {
    serveMine({ rooms: [boss] });
    serveParty(party(1, { title: boss.title }));
    const { router } = await openApp('/me/parties');
    fireEvent.click(await main().findByRole('button', { name: /炎魔速刷/ }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(router.state.location.pathname).toBe('/parties/' + boss.id);
    act(() => {
      router.history.back();
    });
    await main().findByRole('heading', { name: '即時隊伍' });
  });

  it('同房倒數不限制其他房間，也不把詳情的等待時間算進建隊', async () => {
    serveMine({ rooms: [boss, training] });
    const { read } = serveParty(party(1));
    read.mockImplementation(() => limited());
    serveParty(party(2));
    const { client } = await openApp('/me/parties');
    for (const attempt of [1, 2]) {
      fireEvent.click(await main().findByRole('button', { name: /炎魔速刷/ }));
      await main().findByText('操作太頻繁，請稍後再試');
      expect(read).toHaveBeenCalledOnce();
      expect(main().getByRole<HTMLButtonElement>('button', { name: '建立房間' }).disabled).toBe(
        false,
      );
      expect(client.getQueryData(['party', 'write-retry-at'])).toBeUndefined();
      if (attempt === 1) await advance(5000);
    }
    fireEvent.click(main().getByRole('button', { name: /菇菇練等/ }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(button('進入房間').disabled).toBe(false);
  });

  it('最近關閉的房間進入唯讀的房間頁，可以前往參與紀錄', async () => {
    serveMine({ rooms: [ended], history: [record(ended, '2026-12-28T09:20:00Z')] });
    const { read } = serveParty({
      ...party(4, { title: ended.title, status: 'CLOSED', closed_at: '2026-12-28T12:00:00Z' }),
      viewer: { ...party(4).viewer, is_member: true },
    });
    const { router } = await openApp('/me/parties');
    fireEvent.click(await main().findByRole('button', { name: /鐘王雙場/ }));
    await screen.findByRole('heading', { name: '隊伍已關閉' });
    expect(read).toHaveBeenCalledOnce();
    fireEvent.click(button('回到紀錄'));
    await main().findByRole('heading', { name: '今天' });
    expect(router.state.location.href).toBe('/me/parties?view=history');
  });

  it('房間已經看不到時留在原頁說明並重讀，說明稍後消失', async () => {
    const { state, readRooms } = serveMine({ rooms: [boss] });
    server.use(http.get(base + '/parties/' + boss.id, () => problem(404, 'PARTY_NOT_FOUND')));
    const { router } = await openApp('/me/parties');
    const card = await main().findByRole('button', { name: /炎魔速刷/ });
    readRooms.mockClear();
    state.rooms = [];
    fireEvent.click(card);
    await main().findByText('這間房已關閉或不再公開。');
    expect(router.state.location.href).toBe('/me/parties');
    await main().findByText('你還沒有加入隊伍。');
    expect(readRooms).toHaveBeenCalledOnce();
    await advance(5000);
    expect(main().queryByText('這間房已關閉或不再公開。')).toBeNull();
  });

  it('確認房間期間改按另一間時，只進入後來按的那一間', async () => {
    serveMine({ rooms: [boss, training] });
    const gate = pendingResponse();
    server.use(http.get(base + '/parties/' + boss.id, () => gate.promise));
    serveParty(party(2, { title: training.title }));
    const { router } = await openApp('/me/parties');
    fireEvent.click(await main().findByRole('button', { name: /炎魔速刷/ }));
    fireEvent.click(main().getByRole('button', { name: /菇菇練等/ }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    gate.resolve(HttpResponse.json(party(1)));
    await advance(100);
    expect(router.state.location.pathname).toBe('/parties/' + training.id);
  });

  it.each([
    [
      '開啟建房視窗',
      () => {
        fireEvent.click(main().getByRole('button', { name: '建立房間' }));
      },
      '建立房間',
    ],
    [
      '開啟取消申請視窗',
      () => {
        fireEvent.click(main().getByRole('button', { name: /^取消申請/ }));
      },
      '取消加入申請',
    ],
  ] as const)('確認房間期間改為%s時，不再進入先前按的房間', async (_, change, name) => {
    serveMine({ applications: [first] });
    const gate = pendingResponse();
    server.use(
      http.get(base + '/parties/' + first.party_id, () => gate.promise),
      http.get(base + '/catalog/raid-targets', () =>
        HttpResponse.json({ items: raidTargets, next_cursor: null }),
      ),
    );
    const { router } = await openApp('/me/applications');
    fireEvent.click(await main().findByRole('button', { name: /^拉圖斯練手/ }));
    change();
    await screen.findByRole('dialog', { name });
    gate.resolve(HttpResponse.json(party(5)));
    await advance(100);
    expect(router.state.location.href).toBe('/me/applications');
    expect(screen.getByRole('dialog', { name })).toBeTruthy();
  });

  it('確認房間期間切換分頁時，留在切換後的分頁', async () => {
    serveMine({ rooms: [boss], history: [record(training, '2026-12-28T12:18:00Z')] });
    const gate = pendingResponse();
    server.use(http.get(base + '/parties/' + boss.id, () => gate.promise));
    const { router } = await openApp('/me/parties');
    fireEvent.click(await main().findByRole('button', { name: /炎魔速刷/ }));
    fireEvent.click(tab(/參與紀錄/));
    await main().findByRole('button', { name: /菇菇練等/ });
    gate.resolve(HttpResponse.json(party(1)));
    await advance(100);
    expect(router.state.location.href).toBe('/me/parties?view=history');
  });

  it('確認房間期間換成其他人時，不再進入先前按的房間', async () => {
    serveMine({ rooms: [boss] });
    const gate = pendingResponse();
    server.use(http.get(base + '/parties/' + boss.id, () => gate.promise));
    const { router } = await openApp('/me/parties');
    fireEvent.click(await main().findByRole('button', { name: /炎魔速刷/ }));
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    act(notifySessionChanged);
    await screen.findAllByText('雨音');
    gate.resolve(HttpResponse.json(party(1)));
    await advance(100);
    expect(router.state.location.href).toBe('/me/parties');
  });

  it('離線時按房間卡只說明，不進房', async () => {
    serveMine({ rooms: [boss] });
    const { router } = await openApp('/me/parties');
    const card = await main().findByRole('button', { name: /炎魔速刷/ });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    fireEvent.click(card);
    expect(await main().findByText(/離線/)).toBeTruthy();
    expect(router.state.location.href).toBe('/me/parties');
  });
});

describe('我的申請', () => {
  it('每筆顯示房間、目標、時間與申請的角色', async () => {
    serveMine({ applications: [first, second] });
    await openApp('/me/applications');
    await main().findByText('青嵐');
    const items = within(main().getByRole('list', { name: '我的申請' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    for (const text of ['拉圖斯練手，缺補師', '拉圖斯', '今天 21:00', '星野凜', '取消申請'])
      expect(items[0]?.textContent).toContain(text);
    for (const text of ['天空組隊，解每日', '天空之城組隊任務', '即時', '青嵐'])
      expect(items[1]?.textContent).toContain(text);
  });

  it('按卡片進入房間頁', async () => {
    serveParty(party(5));
    serveMine({ applications: [first] });
    const { router } = await openApp('/me/applications');
    fireEvent.click(await main().findByRole('button', { name: /^拉圖斯練手/ }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    expect(router.state.location.pathname).toBe('/parties/' + first.party_id);
  });

  it.each([
    '取消申請視窗開啟期間被移出公會',
    '單房撤銷後只移除這間房的取消確認',
    '單房撤銷公開房的取消確認',
  ])('%s，重讀失敗也不再顯示原房名', async (event) => {
    const guild = '01a23ecd-4444-7000-8000-000000000001';
    const item = application(
      1,
      room(5, '拉圖斯申請', event.includes('公開') ? {} : { scope: 'GUILD', guild_id: guild }),
    );
    const { readApplications, withdraw } = serveMine({ applications: [item, second] });
    await openApp('/me/applications');
    fireEvent.click(await main().findByRole('button', { name: /^取消申請拉圖斯申請/ }));
    expect(dialog('取消加入申請').getByText(item.party.title)).toBeTruthy();
    const before = readApplications.mock.calls.length;
    readApplications.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    act(() => {
      FakeSocket.last.accept();
      const room = event.startsWith('單房') ? 'party:' + item.party.id : 'guild:' + guild;
      FakeSocket.last.emit('subscription.revoked', { room }, 'account:1');
    });
    await waitFor(() => {
      expect(readApplications.mock.calls.length).toBeGreaterThan(before);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.queryByText(item.party.title)).toBeNull();
    expect(main().getByText(second.party.title)).toBeTruthy();
    expect(withdraw).not.toHaveBeenCalled();
  });

  it('按取消申請先確認，按返回時不送出', async () => {
    const { withdraw } = serveMine({ applications: [first] });
    const { router } = await openApp('/me/applications');
    await main().findByText('星野凜');
    fireEvent.click(main().getByRole('button', { name: /^取消申請/ }));
    const confirm = dialog('取消加入申請');
    expect(router.state.location.href).toBe('/me/applications');
    expect(confirm.getByText('確定要收回這筆申請嗎？')).toBeTruthy();
    expect(confirm.getByText('星野凜')).toBeTruthy();
    expect(confirm.getByText('拉圖斯練手，缺補師')).toBeTruthy();
    fireEvent.click(confirm.getByRole('button', { name: '返回' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(withdraw).not.toHaveBeenCalled();
    expect(main().getByText('拉圖斯練手，缺補師')).toBeTruthy();
  });

  it('取消成功後當場移除並更新件數，不等重讀；取消最後一筆後顯示空清單', async () => {
    const { withdraw, readApplications } = serveMine({ applications: [first, second] });
    await openApp('/me/applications');
    await main().findByText('青嵐');
    const gate = pendingResponse();
    readApplications.mockImplementation(() => gate.promise);
    fireEvent.click(main().getByRole('button', { name: /^取消申請拉圖斯練手/ }));
    fireEvent.click(dialog('取消加入申請').getByRole('button', { name: '取消申請' }));
    await waitFor(() => {
      expect(main().queryByText('拉圖斯練手，缺補師')).toBeNull();
    });
    expect(tab(/我的申請/).textContent).toBe('我的申請 1');
    expect(withdraw).toHaveBeenCalledWith(first.party_id, first.id, expect.stringMatching(KEY));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(main().getByRole('heading', { name: '隊伍' }));
    fireEvent.click(main().getByRole('button', { name: /^取消申請天空組隊/ }));
    fireEvent.click(dialog('取消加入申請').getByRole('button', { name: '取消申請' }));
    expect(await main().findByText('目前沒有等待審核的申請。')).toBeTruthy();
    expect(tab(/我的申請/).textContent).toBe('我的申請');
    fireEvent.click(await main().findByRole('button', { name: '回到大廳' }));
    expect(await screen.findByRole('heading', { name: '所有房間' })).toBeTruthy();
  });

  it('房主已經接受時不說成取消成功，重讀申請與隊伍', async () => {
    const { state, withdraw } = serveMine({ applications: [first] });
    withdraw.mockImplementationOnce(() => {
      state.applications = [];
      state.rooms = [first.party];
      return problem(409, 'PARTY_APPLICATION_NOT_PENDING');
    });
    await openApp('/me/applications');
    fireEvent.click(await main().findByRole('button', { name: /^取消申請/ }));
    fireEvent.click(dialog('取消加入申請').getByRole('button', { name: '取消申請' }));
    expect(await main().findByText('這筆申請已經處理過。')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await main().findByText('目前沒有等待審核的申請。')).toBeTruthy();
    fireEvent.click(tab(/我的隊伍/));
    expect(await main().findByRole('button', { name: /拉圖斯練手/ })).toBeTruthy();
  });

  it('上一筆取消申請的房間重讀較晚完成，保留下一筆確認視窗', async () => {
    const { withdraw } = serveMine({ applications: [first, second] });
    const detail = base + '/parties/' + first.party_id;
    server.use(http.get(detail, () => problem(404, 'PARTY_NOT_FOUND')));
    const { client } = await openApp('/me/applications');
    fireEvent.click(await main().findByRole('button', { name: /^拉圖斯練手/ }));
    await main().findByText('這間房已關閉或不再公開。');
    const gate = pendingResponse();
    const reread = vi.fn(() => gate.promise);
    server.use(http.get(detail, reread));
    try {
      fireEvent.click(main().getByRole('button', { name: /^取消申請拉圖斯練手/ }));
      fireEvent.click(dialog('取消加入申請').getByRole('button', { name: '取消申請' }));
      await waitFor(() => {
        expect(reread).toHaveBeenCalledOnce();
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      fireEvent.click(main().getByRole('button', { name: /^取消申請天空組隊/ }));
      expect(dialog('取消加入申請').getByText(second.party.title)).toBeTruthy();
    } finally {
      gate.resolve(HttpResponse.json(party(5)));
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    await advance(100);
    expect(dialog('取消加入申請').getByText(second.party.title)).toBeTruthy();
    expect(withdraw).toHaveBeenCalledOnce();
  });

  it('連線失敗時留在視窗，重送沿用同一把冪等鍵', async () => {
    const { withdraw } = serveMine({ applications: [first] });
    withdraw.mockImplementationOnce(() => HttpResponse.error());
    await openApp('/me/applications');
    fireEvent.click(await main().findByRole('button', { name: /^取消申請/ }));
    const confirm = dialog('取消加入申請');
    fireEvent.click(confirm.getByRole('button', { name: '取消申請' }));
    expect((await confirm.findByRole('alert')).textContent).toBe(
      '無法連線到伺服器，請確認網路後再試',
    );
    expect(main().getByRole('listitem').textContent).toContain('拉圖斯練手，缺補師');
    fireEvent.click(confirm.getByRole('button', { name: '取消申請' }));
    expect(await main().findByText('目前沒有等待審核的申請。')).toBeTruthy();
    const keys = withdraw.mock.calls.map(([, , key]) => key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(KEY);
    expect(keys[1]).toBe(keys[0]);
  });

  it('角色清單讀不到時不顯示角色，仍能取消', async () => {
    const { list } = serveMember();
    list.mockImplementation(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
    serveMine({ applications: [second] });
    await openApp('/me/applications');
    await main().findByText('天空組隊，解每日');
    fireEvent.click(main().getByRole('button', { name: /^取消申請/ }));
    const confirm = dialog('取消加入申請');
    expect(confirm.getByText('天空組隊，解每日')).toBeTruthy();
    fireEvent.click(confirm.getByRole('button', { name: '取消申請' }));
    expect(await main().findByText('目前沒有等待審核的申請。')).toBeTruthy();
  });
});

describe('參與紀錄', () => {
  const history = [
    record(boss, '2026-12-28T12:18:00Z'),
    record(training, '2026-12-28T11:40:00Z', { role: 'LEADER' }),
    record(ended, '2026-12-28T09:20:00Z', { role: 'LEADER', status: 'CLOSED' }),
    record(planned, '2026-12-27T13:05:00Z', { status: 'LEFT' }),
    record(second.party, '2026-12-24T14:00:00Z', { status: 'CLOSED' }),
  ];

  it('依加入日期分段，說明加入時刻、隊長與目前狀態', async () => {
    serveMine({ history });
    await openApp('/me/parties?view=history');
    await main().findByRole('heading', { name: '今天' });
    expect(groups()).toEqual([
      [
        '今天',
        '炎魔速刷，缺一主教20:18 加入在隊中',
        '菇菇練等，歡迎新手19:40 加入 · 隊長在隊中',
        '鐘王雙場，打完收工17:20 加入 · 隊長已關閉',
      ],
      ['昨天', '龍王首推，會帶流程21:05 加入已離隊'],
      ['12 月 24 日', '天空組隊，解每日22:00 加入已關閉'],
    ]);
  });

  it('沒有紀錄時說明，並可以回到大廳', async () => {
    serveMine();
    await openApp('/me/parties?view=history');
    expect(await main().findByText('最近 7 天沒有參與紀錄。')).toBeTruthy();
    expect(main().getByRole('button', { name: '回到大廳' })).toBeTruthy();
  });

  it('看不到的房間留在原頁說明', async () => {
    serveMine({ history });
    server.use(http.get(base + '/parties/' + planned.id, () => problem(404, 'PARTY_NOT_FOUND')));
    const { router } = await openApp('/me/parties?view=history');
    fireEvent.click(await main().findByRole('button', { name: /龍王首推/ }));
    expect(await main().findByText('這間房已關閉或不再公開。')).toBeTruthy();
    expect(router.state.location.href).toBe('/me/parties?view=history');
  });

  it('從紀錄進入已關閉的房間，按回到紀錄返回上一頁', async () => {
    serveMine({ history });
    serveParty({
      ...party(4, { title: ended.title, status: 'CLOSED', closed_at: '2026-12-28T12:00:00Z' }),
      viewer: { ...party(4).viewer, is_member: true },
    });
    const { router } = await openApp('/me/parties?view=history');
    fireEvent.click(await main().findByRole('button', { name: /鐘王雙場/ }));
    await screen.findByRole('heading', { name: '隊伍已關閉' });
    const back = vi.spyOn(router.history, 'back');
    fireEvent.click(button('回到紀錄'));
    await main().findByRole('heading', { name: '今天' });
    expect(back).toHaveBeenCalledOnce();
    expect(router.state.location.href).toBe('/me/parties?view=history');
  });

  it('需要密碼的房間交由房間頁處理', async () => {
    serveMine({ history });
    serveParty(party(3), { password: '1234' });
    await openApp('/me/parties?view=history');
    fireEvent.click(await main().findByRole('button', { name: /龍王首推/ }));
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
  });

  it('翻頁限流後公會撤權清除紀錄，只保留整份重讀及原期限', async () => {
    const { readHistory, page } = serveMine();
    readHistory.mockImplementation((cursor) =>
      cursor ? limited() : page(history.slice(0, 1), 'next'),
    );
    const { client } = await openApp('/me/parties?view=history');
    // 首份公會清單確認前送出的紀錄會重讀，等它完成再計算次數。
    await waitFor(() => {
      expect(client.getQueriesData({ queryKey: ['guild', 'mine'] })[0]?.[1]).toEqual([]);
      expect(client.isFetching()).toBe(0);
    });
    await main().findByText('無法載入更多紀錄。');
    const reads = readHistory.mock.calls.length;
    act(() => {
      FakeSocket.last.accept();
      FakeSocket.last.emit('subscription.revoked', { room: 'guild:' + boss.id }, 'account:1');
    });
    await advance(2500);
    expect(main().queryByText(boss.title)).toBeNull();
    expect(main().queryByText('無法載入更多紀錄。')).toBeNull();
    expect(main().getByRole<HTMLButtonElement>('button', { name: /2[78] 秒/ }).disabled).toBe(true);
    expect(readHistory).toHaveBeenCalledTimes(reads);
    await advance(30000);
    await waitFor(() => {
      expect(readHistory.mock.calls[reads]?.[0]).toBeNull();
    });
  });

  it('首次公會清單已排除公會，較早送出的紀錄晚到時改為重讀', async () => {
    const { readHistory, page } = serveMine({ rooms: [boss] });
    const memberships = pendingResponse();
    const old = pendingResponse();
    const requested = vi.fn(() => memberships.promise);
    readHistory
      .mockImplementationOnce(() => old.promise)
      .mockImplementation(() => page([record(boss, '2026-12-28T12:18:00Z')]));
    server.use(http.get(base + '/me/guilds', () => requested()));
    const { client } = await openApp('/me/parties?view=history');
    await waitFor(() => {
      expect(requested).toHaveBeenCalled();
      expect(readHistory).toHaveBeenCalledOnce();
    });
    memberships.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    await waitFor(() => {
      expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(0);
    });
    const team = room(7, '舊公會的紀錄', { scope: 'GUILD', guild_id: training.id });
    const shown = vi.fn();
    const view = new MutationObserver(() => {
      if (screen.queryByText(team.title)) shown();
    });
    view.observe(document.body, { childList: true, subtree: true });
    old.resolve(page([record(team, '2026-12-28T11:40:00Z')]));
    expect(await main().findByText(boss.title)).toBeTruthy();
    await advance(300);
    view.disconnect();
    expect(shown).not.toHaveBeenCalled();
    expect(readHistory).toHaveBeenCalledTimes(2);
    expect(requested).toHaveBeenCalledOnce();
  });

  it('首次公會清單排除公會前已顯示的紀錄，重讀受限時不繼續顯示', async () => {
    const { readHistory, page } = serveMine({ rooms: [boss] });
    const team = room(7, '舊公會的紀錄', { scope: 'GUILD', guild_id: training.id });
    const memberships = pendingResponse();
    readHistory
      .mockImplementationOnce(() => page([record(team, '2026-12-28T11:40:00Z')]))
      .mockImplementation(() => limited());
    server.use(http.get(base + '/me/guilds', () => memberships.promise));
    await openApp('/me/parties?view=history');
    await main().findByText(team.title);
    memberships.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    expect(await main().findByRole('button', { name: /秒/ })).toBeTruthy();
    expect(main().queryByText(team.title)).toBeNull();
    expect(readHistory).toHaveBeenCalledTimes(2);
  });

  it('自動讀完後續各頁，下一頁失敗時保留已讀到的並可重試', async () => {
    const { readHistory, page } = serveMine();
    let broken = true;
    readHistory.mockImplementation((cursor) => {
      if (!cursor) return page(history.slice(0, 4), 'next');
      return broken ? problem(503, 'SYSTEM_SHUTTING_DOWN') : page(history.slice(4));
    });
    await openApp('/me/parties?view=history');
    await main().findByRole('heading', { name: '昨天' });
    expect(await failure()).toBe('無法載入更多紀錄。');
    expect(groups().map(([title]) => title)).toEqual(['今天', '昨天']);
    broken = false;
    fireEvent.click(main().getByRole('button', { name: '重試' }));
    await main().findByRole('heading', { name: '12 月 24 日' });
    expect(main().queryByRole('alert')).toBeNull();
    expect(groups().map(([title, ...items]) => [title, items.length])).toEqual([
      ['今天', 3],
      ['昨天', 1],
      ['12 月 24 日', 1],
    ]);
  });
});

describe('登入狀態與讀取失敗', () => {
  it.each(['/me/parties', '/me/applications', '/me/parties?view=history'])(
    '未登入開啟 %s 時引導登入，不讀取也不自動開啟視窗',
    async (path) => {
      const { readRooms, readApplications, readHistory } = serveMine({ rooms: [boss] });
      server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
      await openApp(path);
      expect(await main().findByText('登入或建立訪客後，就能看到你的隊伍。')).toBeTruthy();
      expect(main().queryByRole('button', { name: /建立房間/ })).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      for (const read of [readRooms, readApplications, readHistory])
        expect(read).not.toHaveBeenCalled();
      fireEvent.click(main().getByRole('button', { name: '登入' }));
      expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
    },
  );

  it('登入後接著讀取，換成其他人時不顯示前一個帳號的內容', async () => {
    const { state, readRooms } = serveMine({ rooms: [boss] });
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    await openApp('/me/parties');
    await main().findByText('登入或建立訪客後，就能看到你的隊伍。');
    serveMember();
    act(notifySessionChanged);
    await main().findByRole('button', { name: /炎魔速刷/ });
    const gate = pendingResponse();
    readRooms.mockImplementation(() => gate.promise);
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    act(notifySessionChanged);
    await screen.findAllByText('雨音');
    expect(main().queryByRole('button', { name: /炎魔速刷/ })).toBeNull();
    state.rooms = [training];
    readRooms.mockImplementation(() =>
      HttpResponse.json({ items: state.rooms, next_cursor: null }),
    );
    gate.resolve(HttpResponse.json({ items: [training], next_cursor: null }));
    await main().findByRole('button', { name: /菇菇練等/ });
  });

  it.each([
    ['/me/parties', '炎魔速刷，缺一主教'],
    ['/me/applications', '拉圖斯練手，缺補師'],
    ['/me/parties?view=history', '菇菇練等，歡迎新手'],
  ])('在 %s 登出後改為引導登入，不再顯示原本的內容', async (path, text) => {
    serveMine({
      rooms: [boss],
      applications: [first],
      history: [record(training, '2026-12-28T12:18:00Z')],
    });
    await openApp(path);
    await main().findByText(text);
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    act(notifySessionChanged);
    await main().findByText('登入或建立訪客後，就能看到你的隊伍。');
    expect(main().queryByText(text)).toBeNull();
    expect(tab(/我的申請/).textContent).toBe('我的申請');
  });

  it.each(['/me/parties', '/me/applications', '/me/parties?view=history'])(
    '背景核對身分失敗後不顯示上次的 %s，原帳號核對成功才能再看',
    async (path) => {
      serveMine({
        rooms: [boss],
        applications: [application(1, boss)],
        history: [record(boss, '2026-12-28T12:18:00Z')],
      });
      const { client } = await openApp(path);
      await main().findByText(boss.title);
      const queryKey = ['identity', 'me'];
      server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
      await act(() => client.invalidateQueries({ queryKey }));
      expect(client.getQueryData(queryKey)).toBeTruthy();
      await waitFor(() => {
        expect(main().queryByText(boss.title)).toBeNull();
      });
      serveMember();
      await act(() => client.invalidateQueries({ queryKey }));
      expect(await main().findByText(boss.title)).toBeTruthy();
    },
  );

  it.each([
    ['/me/parties', '無法取得隊伍。'],
    ['/me/applications', '無法取得申請。'],
    ['/me/parties?view=history', '無法取得紀錄。'],
  ])('登出後同帳號重登，%s 重讀失敗也不顯示上次的公會房名', async (path, message) => {
    const privateRoom = { ...boss, scope: 'GUILD' as const, guild_id: training.id };
    const mine = serveMine({
      rooms: [privateRoom],
      applications: [application(1, privateRoom)],
      history: [record(privateRoom, '2026-12-28T12:18:00Z')],
    });
    await openApp(path);
    await main().findByText(boss.title);
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    act(notifySessionChanged);
    await main().findByText('登入或建立訪客後，就能看到你的隊伍。');
    serveMember();
    for (const read of [mine.readRooms, mine.readApplications, mine.readHistory])
      read.mockImplementation(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
    act(notifySessionChanged);
    expect(await failure()).toBe(message);
    expect(main().queryByText(boss.title)).toBeNull();
  });

  it.each([
    ['/me/parties', '無法取得隊伍。', 'readRooms'],
    ['/me/applications', '無法取得申請。', 'readApplications'],
    ['/me/parties?view=history', '無法取得紀錄。', 'readHistory'],
  ] as const)('開啟 %s 時讀取失敗可以重試', async (path, text, endpoint) => {
    const items = {
      readRooms: [boss],
      readApplications: [application(1, boss)],
      readHistory: [record(boss, '2026-12-28T12:18:00Z')],
    };
    const mine = serveMine();
    const read = mine[endpoint];
    read.mockImplementation(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
    await openApp(path);
    expect(await failure()).toBe(text);
    // 重試後仍然失敗時，焦點留在這個畫面。
    const retry = main().getByRole('button', { name: '重試' });
    retry.focus();
    fireEvent.click(retry);
    await waitFor(() => {
      expect(main().queryByRole('alert')).toBeNull();
    });
    expect(await failure()).toBe(text);
    expect(document.activeElement?.textContent).toBe('隊伍');
    read.mockImplementation(() => mine.page(items[endpoint]));
    fireEvent.click(main().getByRole('button', { name: '重試' }));
    expect(await main().findByText('炎魔速刷，缺一主教')).toBeTruthy();
    expect(main().queryByRole('alert')).toBeNull();
  });

  it('限流倒數中登出再以同帳號登入，仍須等原期限才能重讀', async () => {
    const { readRooms } = serveMine({ rooms: [boss] });
    readRooms.mockImplementationOnce(() => limited());
    await openApp('/me/parties');
    await main().findByRole('button', { name: /30 秒/ });
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    act(notifySessionChanged);
    await main().findByText('登入或建立訪客後，就能看到你的隊伍。');
    await advance(2000);
    serveMember();
    act(notifySessionChanged);
    const retry = await main().findByRole<HTMLButtonElement>('button', { name: /2\d 秒/ });
    expect(retry.disabled).toBe(true);
    expect(readRooms).toHaveBeenCalledOnce();
    await advance(30000);
    fireEvent.click(retry);
    await main().findByText(boss.title);
  });

  it('被限流時倒數後才能重試', async () => {
    const { readRooms } = serveMine({ rooms: [boss] });
    readRooms.mockImplementation(() => limited());
    await openApp('/me/parties');
    const retry = await main().findByRole<HTMLButtonElement>('button', { name: /30 秒/ });
    expect(retry.disabled).toBe(true);
  });

  it('重讀失敗時保留內容並說明', async () => {
    const { readRooms } = serveMine({ rooms: [boss] });
    const { client } = await openApp('/me/parties');
    await main().findByRole('button', { name: /炎魔速刷/ });
    readRooms.mockImplementation(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
    act(() => void client.invalidateQueries());
    expect(await failure()).toBe('無法取得最新內容。');
    expect(main().getByRole('button', { name: /炎魔速刷/ })).toBeTruthy();
    expect(main().getByRole('button', { name: '重試' })).toBeTruthy();
  });
});

describe('即時更新', () => {
  function connect() {
    act(() => {
      FakeSocket.last.accept();
    });
  }
  function emit(type: string, data: object, place = 'account') {
    act(() => {
      FakeSocket.last.emit(type, data, place);
    });
  }
  async function openMine(path: string, mine: Parameters<typeof serveMine>[0]) {
    const served = serveMine(mine);
    const app = await openApp(path);
    connect();
    await waitFor(() => {
      expect(app.client.isFetching()).toBe(0);
    });
    await advance(2500);
    return { ...served, ...app };
  }

  it.each(['隊伍', '隊聊先撤銷', '申請', '紀錄'])(
    '公會撤權時清除%s中的房名，保留背景重讀的限流期限',
    async (view) => {
      const team = room(7, '本會的私人團', { scope: 'GUILD', guild_id: boss.id });
      const rooms = view === '隊伍' || view === '隊聊先撤銷';
      const path = rooms
        ? '/me/parties'
        : view === '申請'
          ? '/me/applications'
          : '/me/parties?view=history';
      const { client, readRooms, readApplications, readHistory } = await openMine(path, {
        rooms: [team, boss],
        applications: [application(3, team), second],
        history: [record(team, '2026-12-28T12:15:00Z')],
      });
      expect(await main().findByText(team.title)).toBeTruthy();
      const read = rooms ? readRooms : view === '申請' ? readApplications : readHistory;
      read.mockImplementation(() => {
        if (view !== '紀錄') return limited();
        const unavailable = problem(503, 'SYSTEM_SHUTTING_DOWN');
        unavailable.headers.set('Retry-After', '30');
        return unavailable;
      });
      await act(() => client.invalidateQueries({ queryKey: ['party', 'mine'] }));
      expect(await main().findByRole('button', { name: /30 秒/ })).toBeTruthy();
      read.mockClear();
      if (view === '隊聊先撤銷')
        emit('subscription.revoked', { room: `party:${team.id}:chat` }, 'account:1');
      emit('subscription.revoked', { room: 'guild:' + boss.id }, 'account:1');
      await advance(2500);
      expect(main().queryByText(team.title)).toBeNull();
      if (view !== '紀錄')
        expect(main().getByText(rooms ? boss.title : second.party.title)).toBeTruthy();
      expect(read).not.toHaveBeenCalled();
      expect(main().getByRole<HTMLButtonElement>('button', { name: /2[78] 秒/ }).disabled).toBe(
        true,
      );
    },
  );

  it('單房撤銷後參與紀錄重讀失敗，隱藏該房並保留其他紀錄', async () => {
    const team = room(7, '原公會活動', { scope: 'GUILD', guild_id: boss.id });
    const { readHistory } = await openMine('/me/parties?view=history', {
      history: [record(team, '2026-12-28T12:15:00Z'), record(boss, '2026-12-28T10:15:00Z')],
    });
    expect(await main().findByText(team.title)).toBeTruthy();
    readHistory.mockClear();
    readHistory.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    emit('subscription.revoked', { rooms: ['party:' + team.id] }, 'account:1');
    await waitFor(() => {
      expect(readHistory).toHaveBeenCalled();
    });
    expect(main().queryByText(team.title)).toBeNull();
    expect(main().getByText(boss.title)).toBeTruthy();
  });

  it('自己的房間有新版本時重讀，其他房間的變動不重讀', async () => {
    const { state, readRooms } = await openMine('/me/parties', { rooms: [boss] });
    expect(FakeSocket.last.partyRooms).toContain('parties:public');
    readRooms.mockClear();
    emit('parties.changed', { party_id: training.id, revision: 9 }, 'parties:public');
    emit('parties.changed', { party_id: boss.id, revision: 1 }, 'parties:public');
    await advance(2500);
    expect(readRooms).not.toHaveBeenCalled();
    state.rooms = [{ ...boss, title: '炎魔改約晚上', revision: 2 }];
    emit('parties.changed', { party_id: boss.id, revision: 2 }, 'parties:public');
    expect(await main().findByRole('button', { name: /炎魔改約晚上/ })).toBeTruthy();
  });

  it('隱藏房間訂閱被拒，重讀失敗也只撤下該房', async () => {
    const hidden = { ...training, scope: 'GUILD' as const, guild_id: boss.id };
    const { readRooms } = await openMine('/me/parties', { rooms: [hidden, boss] });
    const subscription = FakeSocket.last.sent.find(
      (frame) => frame.op === 'subscribe' && frame.room === 'party:' + hidden.id,
    );
    expect(subscription).toBeDefined();
    readRooms.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    act(() => {
      FakeSocket.last.receive({
        op: 'error',
        ref: subscription?.ref,
        code: 'ACCESS_FORBIDDEN',
        message: '',
      });
    });
    await waitFor(() => {
      expect(main().queryByText(hidden.title)).toBeNull();
    });
    expect(main().getByText(boss.title)).toBeTruthy();
  });

  it('隱藏中的房間有新版本時，我的隊伍與參與紀錄都更新', async () => {
    const place = 'party:' + training.id;
    const { state } = await openMine('/me/parties', {
      rooms: [training, boss],
      history: [record(training, '2026-12-28T11:40:00Z')],
    });
    // 隱藏期間的變動只通知房內，公開的房間不必另外訂閱。
    expect(FakeSocket.last.partyRooms).toContain(place);
    expect(FakeSocket.last.partyRooms).not.toContain('party:' + boss.id);
    state.rooms = [{ ...training, title: '菇菇練等，換 8 頻', revision: 2 }, boss];
    state.history = [record({ ...training, title: '菇菇練等，換 8 頻' }, '2026-12-28T11:40:00Z')];
    emit('party.updated', { party_id: training.id, revision: 2 }, place);
    expect(await main().findByRole('button', { name: /菇菇練等，換 8 頻/ })).toBeTruthy();

    fireEvent.click(tab(/參與紀錄/));
    await main().findByRole('button', { name: /菇菇練等，換 8 頻/ });
    await advance(2500);
    state.history = [record({ ...training, title: '菇菇練等，換 9 頻' }, '2026-12-28T11:40:00Z')];
    emit('party.updated', { party_id: training.id, revision: 3 }, place);
    expect(await main().findByRole('button', { name: /菇菇練等，換 9 頻/ })).toBeTruthy();
  });

  it.each(['party.member_joined', 'party.member_left', 'party.status_changed', 'party.closed'])(
    '隱藏中的房間收到 %s 時也更新',
    async (type) => {
      const { state } = await openMine('/me/parties', { rooms: [training] });
      expect(main().getByRole('button', { name: /菇菇練等/ }).textContent).toContain('3 / 6');
      state.rooms = [{ ...training, member_count: 4, revision: 2 }];
      emit(type, { party_id: training.id, revision: 2 }, 'party:' + training.id);
      await waitFor(() => {
        expect(main().getByRole('button', { name: /菇菇練等/ }).textContent).toContain('4 / 6');
      });
    },
  );

  it.each([
    ['/me/parties', 'readRooms'],
    ['/me/applications', 'readApplications'],
    ['/me/parties?view=history', 'readHistory'],
  ] as const)('在 %s 連續變動時立即重讀一次，之後最多每 2 秒一次', async (path, endpoint) => {
    const mine = await openMine(path, {
      rooms: [boss],
      applications: [application(1, boss)],
      history: [record(boss, '2026-12-28T12:18:00Z')],
    });
    const read = mine[endpoint];
    read.mockClear();
    for (const revision of [2, 3, 4]) {
      emit('parties.changed', { party_id: boss.id, revision }, 'parties:public');
      await advance(300);
    }
    expect(read).toHaveBeenCalledOnce();
    await advance(2000);
    expect(read).toHaveBeenCalledTimes(2);
    await advance(2500);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('申請中的房間有新版本時重讀申請，沒有變動或其他房間不重讀', async () => {
    const { state, readApplications } = await openMine('/me/applications', {
      applications: [first],
    });
    readApplications.mockClear();
    emit('parties.changed', { party_id: first.party_id, revision: 1 }, 'parties:public');
    emit('parties.changed', { party_id: boss.id, revision: 9 }, 'parties:public');
    await advance(2500);
    expect(readApplications).not.toHaveBeenCalled();
    state.applications = [
      { ...first, party: { ...first.party, title: '拉圖斯改約晚上', revision: 2 } },
    ];
    emit('parties.changed', { party_id: first.party_id, revision: 2 }, 'parties:public');
    expect(await main().findByText('拉圖斯改約晚上')).toBeTruthy();
  });

  it('房間被關閉時保留原本的卡片，讀完後移到最近關閉', async () => {
    const { state, page, readRooms } = await openMine('/me/parties', { rooms: [boss] });
    const { promise, resolve } = pendingResponse();
    readRooms.mockImplementationOnce(() => promise);
    readRooms.mockClear();
    emit('subscription.revoked', { rooms: [`party:${boss.id}`, `party:${boss.id}:chat`] });
    await waitFor(() => {
      expect(readRooms).toHaveBeenCalledOnce();
    });
    await advance(100);
    expect(groups()).toHaveLength(1);
    expect(main().getByRole('heading', { name: '即時隊伍' })).toBeTruthy();
    state.rooms = [{ ...boss, status: 'CLOSED', revision: 2 }];
    resolve(page(state.rooms));
    expect(await main().findByRole('heading', { name: '最近關閉' })).toBeTruthy();
    expect(groups()).toEqual([['最近關閉', '炎魔速刷，缺一主教殘暴炎魔']]);
  });

  it('本人當房主的角色改名後，房間卡更新名稱', async () => {
    const { leader } = boss;
    if (!leader) throw new Error('房間沒有房主');
    const mine = { ...boss, leader: { ...leader, id: hoshino.id, name: hoshino.name } };
    const { state } = await openMine('/me/parties', { rooms: [mine] });
    expect(main().getByRole('button', { name: /炎魔速刷/ }).textContent).toContain('星野凜');
    state.rooms = [{ ...mine, leader: { ...mine.leader, name: '星野澪' } }];
    emit('character.updated', { character_id: hoshino.id });
    await waitFor(() => {
      expect(main().getByRole('button', { name: /炎魔速刷/ }).textContent).toContain('星野澪');
    });
  });

  it('申請被審核後從清單移除，件數一起更新', async () => {
    const { state } = await openMine('/me/applications', { applications: [first, second] });
    state.applications = [second];
    emit('notification.created', {
      ...idleNotice(first.party_id, 'WARNED'),
      type: 'party.application_rejected',
      data: { party_id: first.party_id },
    });
    await waitFor(() => {
      expect(main().queryByText('拉圖斯練手，缺補師')).toBeNull();
    });
    expect(tab(/我的申請/).textContent).toBe('我的申請 1');
  });

  it('被移出隊伍後紀錄改為已離隊', async () => {
    const { state } = await openMine('/me/parties?view=history', {
      rooms: [boss],
      history: [record(boss, '2026-12-28T12:18:00Z')],
    });
    expect(main().getByText('在隊中')).toBeTruthy();
    state.history = [record(boss, '2026-12-28T12:18:00Z', { status: 'LEFT' })];
    emit('subscription.revoked', { rooms: [`party:${boss.id}`, `party:${boss.id}:chat`] });
    expect(await main().findByText('已離隊')).toBeTruthy();
  });
});

describe('建立房間', () => {
  beforeEach(() => {
    server.use(
      http.get(base + '/catalog/raid-targets', () =>
        HttpResponse.json({ items: raidTargets, next_cursor: null }),
      ),
      http.get(base + '/catalog/maps', () => HttpResponse.json({ items: maps, next_cursor: null })),
    );
  });

  it.each(['/me/parties', '/me/applications', '/me/parties?view=history'])(
    '在 %s 開啟建房視窗，切換分頁後保留填過的內容',
    async (path) => {
      serveMine();
      await openApp(path);
      fireEvent.click(await main().findByRole('button', { name: '建立房間' }));
      await screen.findByRole('dialog', { name: '建立房間' });
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: '房間名稱' });
      fireEvent.change(input, { target: { value: '晚上打王' } });
      fireEvent.click(dialog('建立房間').getByRole('button', { name: '關閉' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      const other = path.endsWith('applications') ? /參與紀錄/ : /我的申請/;
      fireEvent.click(tab(other));
      await waitFor(() => {
        expect(tab(other).getAttribute('aria-current')).toBe('page');
      });
      fireEvent.click(main().getByRole('button', { name: '建立房間' }));
      await screen.findByRole('dialog', { name: '建立房間' });
      expect(screen.getByRole<HTMLInputElement>('textbox', { name: '房間名稱' }).value).toBe(
        '晚上打王',
      );
    },
  );

  it('沒有目前角色時在上方說明', async () => {
    serveMember({ items: [roles.shimo], current: null });
    serveMine();
    await openApp('/me/parties');
    await main().findByText('你還沒有加入隊伍。');
    fireEvent.click(main().getByRole('button', { name: '建立房間' }));
    expect(await main().findByText('請先從帳號選單選擇目前角色。')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it('隊伍頁也列出自己坐在其他席位的房間，席位內容由房間頁顯示', async () => {
  serveMine({ rooms: [boss] });
  serveParty(
    {
      ...party(1, { title: boss.title }, [slot(5, { member: seated(hoshino) })]),
      viewer: { ...party(1).viewer, is_member: true },
    },
    { characters: [hoshino] },
  );
  await openApp('/me/parties');
  fireEvent.click(await main().findByRole('button', { name: /炎魔速刷/ }));
  expect(await screen.findByText('（你的角色）')).toBeTruthy();
});
