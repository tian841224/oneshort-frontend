import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  limited,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../../features/identity/fixtures';
import { seated, serveParty, slot } from '../../features/party/fixtures';
import { advance, button, dialog, openApp } from '../../mocks/app';
import {
  as,
  emit,
  id,
  KEY,
  mine,
  type Party,
  path,
  seats,
  setUpPartyPage,
  shown,
  socket,
} from '../../mocks/party-page';

const { hoshino, aoi, amane } = roles;
const manual: Partial<Party> = { status: 'HIDDEN', hidden_reason: 'MANUAL' };

setUpPartyPage();

function mocked(
  overrides: Partial<Party>,
  slots: Party['slots'],
  viewer: Partial<Party['viewer']>,
) {
  serveMember();
  return serveParty({ ...as(viewer, overrides), slots }, { characters: [hoshino, aoi] });
}

/** 本人（星野凜）是房主，第 5 席是空位。 */
function serveHost(overrides: Partial<Party> = {}) {
  return mocked(overrides, [slot(1, mine(hoshino, { role: 'LEADER' })), slot(5)], {
    is_member: true,
    is_manager: true,
  });
}

async function openRoom() {
  const app = await openApp(path);
  await screen.findAllByText('（你的角色）');
  return app;
}

/** 底部的操作，不含席位與標題列。 */
function actions() {
  const bottom = screen.getByRole('button', { name: /^(關閉房間|離開隊伍)$/ }).parentElement;
  return within(bottom ?? document.body)
    .getAllByRole('button')
    .map((item) => item.textContent);
}

describe('隱藏房間', () => {
  it('房主隱藏後顯示閒置，按重新公開後恢復，都不另外確認', async () => {
    const { edit } = serveHost();
    await openRoom();
    expect(actions()).toEqual(['關閉房間', '隱藏房間', '調整空位']);
    fireEvent.click(button('隱藏房間'));
    expect(await screen.findByText('閒置')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(actions()).toEqual(['關閉房間', '重新公開', '調整空位']);
    fireEvent.click(button('重新公開'));
    expect(await screen.findByText('已入隊')).toBeTruthy();
    expect(actions()).toEqual(['關閉房間', '隱藏房間', '調整空位']);
    expect(edit.mock.calls).toEqual([
      [{ hidden: true }, expect.stringMatching(KEY)],
      [{ hidden: false }, expect.stringMatching(KEY)],
    ]);
  });

  it('因閒置而隱藏時也能重新公開', async () => {
    const { edit } = serveHost({ status: 'HIDDEN', hidden_reason: 'IDLE' });
    await openRoom();
    fireEvent.click(button('重新公開'));
    expect(await screen.findByText('已入隊')).toBeTruthy();
    expect(edit).toHaveBeenCalledWith({ hidden: false }, expect.stringMatching(KEY));
  });

  it('隱藏中房主仍可編輯、調整空位與關閉，其他角色要重新公開後才能加入', async () => {
    serveHost(manual);
    await openRoom();
    for (const name of ['編輯房間', '調整空位', '關閉房間', '調整條件，第 5 席'])
      expect(button(name).disabled).toBe(false);
    expect(screen.queryByRole('button', { name: /加入隊伍/ })).toBeNull();
    fireEvent.click(button('重新公開'));
    expect(await screen.findByRole('button', { name: '加入隊伍，第 5 席' })).toBeTruthy();
  });

  it('其他隊員看到閒置，只能離開隊伍', async () => {
    mocked(manual, [slot(5, mine(hoshino)), slot(6)], { is_member: true });
    await openRoom();
    expect(screen.getByText('閒置')).toBeTruthy();
    expect(actions()).toEqual(['離開隊伍']);
  });

  it('送出期間不能進行其他操作', async () => {
    const { edit } = serveHost();
    await openRoom();
    const gate = pendingResponse();
    edit.mockImplementationOnce(() => gate.promise);
    fireEvent.click(button('隱藏房間'));
    for (const name of ['隱藏房間', '關閉房間', '調整空位', '編輯房間'])
      expect(button(name).disabled).toBe(true);
    gate.resolve(problem(503, 'SYSTEM_SHUTTING_DOWN'));
    await screen.findByRole('alert');
    expect(button('隱藏房間').disabled).toBe(false);
  });

  it('狀態剛被改變時重讀房間並說明', async () => {
    const { edit, state } = serveHost();
    await openRoom();
    edit.mockImplementationOnce(() => {
      state.party = { ...state.party, ...manual, revision: 2 };
      return problem(409, 'PARTY_VISIBILITY_CONFLICT');
    });
    fireEvent.click(button('隱藏房間'));
    expect((await screen.findByRole('alert')).textContent).toBe('房間狀態剛有變動，請確認後再試。');
    expect(await screen.findByRole('button', { name: '重新公開' })).toBeTruthy();
  });

  it('連線中斷時說明原因並維持原樣，重按沿用冪等鍵', async () => {
    const { edit } = serveHost();
    await openRoom();
    edit.mockImplementationOnce(() => HttpResponse.error());
    fireEvent.click(button('隱藏房間'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      '無法連線到伺服器，請確認網路後再試',
    );
    fireEvent.click(button('隱藏房間'));
    await screen.findByText('閒置');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(edit).toHaveBeenCalledTimes(2);
    expect(edit.mock.calls[1]).toEqual(edit.mock.calls[0]);
  });

  it('操作太頻繁時倒數，期間不能再送出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { edit } = serveHost();
    await openRoom();
    edit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    fireEvent.click(button('隱藏房間'));
    expect(await screen.findByText('30 秒後可重試')).toBeTruthy();
    expect(button('隱藏房間').disabled).toBe(true);
    await advance(30_000);
    expect(button('隱藏房間').disabled).toBe(false);
  });
});

describe('離開隱藏的房間', () => {
  function leave(character?: string) {
    fireEvent.click(button('離開隊伍'));
    const form = dialog('離開隊伍');
    if (character) fireEvent.click(form.getByRole('radio', { name: new RegExp(character) }));
    fireEvent.click(form.getByRole('button', { name: '離開隊伍' }));
  }

  it('自己離隊後直接回到大廳，不說明房間已關閉', async () => {
    const { leave: sent, read } = mocked(manual, [slot(5, mine(hoshino)), slot(6)], {
      is_member: true,
    });
    const { router } = await openRoom();
    sent.mockImplementationOnce(() => {
      read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
      return new HttpResponse(null, { status: 204 });
    });
    leave();
    await screen.findByRole('button', { name: /菇菇練等/ });
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByText(/已關閉|移出/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('離開因閒置而隱藏的房間後，房間恢復公開，留在同一頁', async () => {
    const { leave: sent, state } = mocked(
      { status: 'HIDDEN', hidden_reason: 'IDLE' },
      [slot(5, mine(hoshino)), slot(6)],
      { is_member: true },
    );
    const { router } = await openRoom();
    sent.mockImplementationOnce(() => {
      // 離隊也算有人操作房間。
      state.party = { ...as({}), slots: [slot(5), slot(6)] };
      return new HttpResponse(null, { status: 204 });
    });
    leave();
    await shown('隊伍詳情');
    expect(router.state.location.pathname).toBe(path);
    expect(screen.queryByText('閒置')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('離開公開的房間後繼續看房，之後房間關閉時仍說明原因', async () => {
    const {
      leave: sent,
      read,
      state,
    } = mocked({}, [slot(5, mine(hoshino)), slot(6)], {
      is_member: true,
    });
    await openRoom();
    socket();
    sent.mockImplementationOnce(() => {
      state.party = { ...state.party, viewer: as({}).viewer, slots: [slot(5), slot(6)] };
      return new HttpResponse(null, { status: 204 });
    });
    leave();
    await shown('隊伍詳情');
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    emit('parties.changed', { party_id: id, revision: 9 }, 'public');
    expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
  });

  it('還有其他角色在隊時留在房間', async () => {
    mocked(manual, [slot(5, mine(hoshino)), slot(6, mine(aoi))], { is_member: true });
    await openRoom();
    leave('青嵐');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('閒置')).toBeTruthy();
    expect(seats()).toEqual([expect.stringContaining('星野凜'), expect.stringContaining('開放')]);
  });

  it('離隊失敗後房間才關閉時，仍說明原因', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { leave: sent, read } = mocked(manual, [slot(5, mine(hoshino)), slot(6)], {
      is_member: true,
    });
    await openRoom();
    socket();
    sent.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    leave();
    await dialog('離開隊伍').findByRole('alert');
    await advance(100);
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    emit('subscription.revoked', { rooms: ['party:' + id] }, 'account:1');
    expect(await screen.findByText('你已被移出這支隊伍。')).toBeTruthy();
  });
});

describe('已關閉的房間', () => {
  const done: Partial<Party> = {
    status: 'CLOSED',
    close_reason: 'LEADER_CLOSED',
    closed_at: '2026-12-25T13:46:00Z',
    channel: '16',
    note: '先入隊再到入口集合。',
  };
  const crew = [
    slot(1, { member: seated({ ...amane, player_code: null }, { role: 'LEADER' }) }),
    slot(2, mine(hoshino)),
    slot(3, { member: seated(null, { placeholder_label: '朋友' }) }),
    slot(4),
    slot(5, { is_open: false }),
  ];

  function serveClosed(overrides: Partial<Party> = {}) {
    // 關閉後所有人的資格都是 false。
    return mocked({ ...done, ...overrides }, crew, {});
  }

  it('只顯示名稱、目標、關閉時間、原因與隊員，沒有任何操作', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.parse('2026-12-25T14:00:00Z') });
    serveClosed();
    const { router } = await openRoom();
    await shown('隊伍已關閉');
    expect(screen.getByRole('heading', { name: '菇菇練等，歡迎新手' })).toBeTruthy();
    expect(screen.getByText('大菇菇 · 今天 21:46 關閉')).toBeTruthy();
    expect(screen.getByText('房主已關閉房間。')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '隊伍成員 3' })).toBeTruthy();
    expect(seats()).toEqual([
      expect.stringMatching(/^01.*隊長/),
      expect.stringMatching(/^02星野凜（你的角色）/),
      '03朋友',
    ]);
    for (const text of ['已關閉', '開放', '16 頻', '先入隊再到入口集合。'])
      expect(screen.queryByText(text)).toBeNull();
    const main = within(screen.getByRole('main'));
    expect(main.getAllByRole('button').map((item) => item.textContent)).toEqual(['回到紀錄']);
    fireEvent.click(button('回到紀錄'));
    await waitFor(() => {
      expect(router.state.location.href).toBe('/me/parties?view=history');
    });
  });

  it.each([
    ['IDLE_TIMEOUT', '太久沒有動靜，房間已自動關閉。'],
    ['LEADER_EXPIRED', '房主已離開，房間已關閉。'],
    ['GUILD_DISBANDED', '公會已解散，房間已關閉。'],
    ['EMPTY', '房主離開公會後沒有人接任，房間已關閉。'],
    ['ADMIN', '管理員已關閉房間。'],
  ] as const)('原因是 %s 時說明「%s」', async (close_reason, text) => {
    serveClosed({ close_reason });
    await openRoom();
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('後端新增前端還不認得的原因時不說明', async () => {
    serveClosed({ close_reason: 'LATER' as Party['close_reason'] });
    await openRoom();
    await shown('隊伍已關閉');
    expect(screen.queryByText(/LATER|房間已/)).toBeNull();
  });

  it('在房間頁時房主關閉，同一頁改成已關閉，開著的離隊視窗一起關閉', async () => {
    const { state } = mocked({}, [slot(5, mine(hoshino)), slot(6)], { is_member: true });
    const { router } = await openRoom();
    socket();
    fireEvent.click(button('離開隊伍'));
    state.party = {
      ...as({}, { ...done, revision: 2 }),
      slots: [slot(5, mine(hoshino)), slot(6)],
    };
    emit('party.closed', { party_id: id, revision: 2, close_reason: 'LEADER_CLOSED' });
    await shown('隊伍已關閉');
    expect(router.state.location.pathname).toBe(path);
    expect(screen.getByText('房主已關閉房間。')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seats()).toHaveLength(1);
    expect(document.activeElement?.textContent).toBe('隊伍已關閉');
  });

  it('房主在其他裝置關閉房間時，開著的關閉視窗一起關閉', async () => {
    const { state } = serveHost();
    await openRoom();
    socket();
    fireEvent.click(button('關閉房間'));
    dialog('關閉房間');
    state.party = {
      ...as({}, { ...done, revision: 2 }),
      slots: [slot(1, mine(hoshino, { role: 'LEADER' })), slot(5)],
    };
    emit('party.closed', { party_id: id, revision: 2, close_reason: 'LEADER_CLOSED' });
    await shown('隊伍已關閉');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
