import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  base,
  created,
  guest,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../../features/identity/fixtures';
import { jobs, party, seated, serveParty, slot, slotId } from '../../features/party/fixtures';
import { advance, button, dialog, openApp, setWidth } from '../../mocks/app';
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
import { publicRooms, server } from '../../mocks/server';
import { notifySessionChanged, restartQueries } from '../../shared/api';

const { hoshino, aoi, amane } = roles;
const strong = { ...amane, level: 180 };

setUpPartyPage();

/** 從大廳的預覽按「進入房間」。 */
async function enterFromLobby() {
  fireEvent.pointerEnter(await screen.findByRole('button', { name: /菇菇練等/ }), {
    pointerType: 'mouse',
  });
  const enter = await screen.findByRole<HTMLButtonElement>('button', { name: '進入房間' });
  expect(enter.disabled).toBe(false);
  fireEvent.click(enter);
}

/** 第二次讀取身分要等 gate 完成，也就是退回大廳後的重讀。 */
function holdIdentity(answer: () => Response) {
  const gate = pendingResponse();
  const me = vi
    .fn<() => Response | Promise<Response>>(answer)
    .mockImplementationOnce(answer)
    .mockImplementationOnce(() => gate.promise);
  server.use(http.get(base + '/me', () => me()));
  return {
    me,
    finish: () => {
      gate.resolve(answer());
    },
  };
}

describe('還沒進房', () => {
  it('未登入時可以看詳情，顯示目標、時間、頻道、備註與席位，不顯示加入按鈕', async () => {
    serveParty(
      party(2, { note: '缺補師，會打就好', channel: '16' }, [
        slot(2, { member: seated(null, { placeholder_label: '朋友' }) }),
        slot(3, { is_open: false }),
        slot(4, { job_class_ids: [232], min_level: 140 }),
      ]),
    );
    await openApp(path);
    await shown('隊伍詳情');
    const main = screen.getByRole('main').textContent;
    for (const text of [
      '菇菇練等，歡迎新手',
      '大菇菇 · 即時',
      '開放',
      '招募中',
      '16 頻',
      '缺補師，會打就好',
      '2 / 4',
    ])
      expect(main).toContain(text);
    await waitFor(() => {
      expect(seats()).toEqual([
        '01狐狸拿鐵隊長Lv. 161 英雄',
        '02朋友',
        '03未開放',
        '04開放主教 Lv.140+',
      ]);
    });
    expect(screen.queryByRole('button', { name: /加入/ })).toBeNull();
    expect(await screen.findByRole('heading', { name: '大廳聊天' })).toBeTruthy();
    expect(screen.queryByText('隊伍聊天')).toBeNull();
  });

  it('隊長佔位但沒有填名稱時顯示已保留', async () => {
    serveParty(party(2, {}, [slot(2, { member: seated(null) })]));
    await openApp(path);
    await shown('隊伍詳情');
    expect(seats()[1]).toBe('02已保留');
  });

  it('公開房背景身分重驗失敗時仍顯示空位條件，但不列出本人的角色', async () => {
    serveMember();
    serveParty(as({}, {}, [slot(5, { min_level: 140, note: '需要祈禱技能' })]));
    const { client } = await openApp(path);
    const queryKey = ['identity', 'me'];
    await screen.findByRole('button', { name: '加入隊伍，第 5 席' });
    expect(seats()[1]).toMatch(/星野凜.*符合此空位/);

    server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
    await act(() => client.invalidateQueries({ queryKey }));
    await waitFor(() => {
      expect(seats()[1]).toContain('需要祈禱技能');
      expect(seats()[1]).not.toContain('星野凜');
      expect(screen.queryByRole('button', { name: '加入隊伍，第 5 席' })).toBeNull();
    });
    serveMember();
    await act(() => client.invalidateQueries({ queryKey }));
    await waitFor(() => {
      expect(seats()[1]).toMatch(/星野凜.*符合此空位/);
    });
  });

  it('空位的備註顯示在條件下方，符合條件的說明再接在後面', async () => {
    serveMember();
    serveParty(
      as({ is_visitor: true }, {}, [slot(5, { min_level: 140, note: '需要祈禱技能' }), slot(6)]),
    );
    await openApp(path);
    await screen.findByRole('button', { name: '加入隊伍，第 5 席' });
    expect(seats()[1]).toMatch(/^05開放職業不限 Lv\.140\+需要祈禱技能星野凜.*符合此空位加入隊伍$/);
  });

  it('按進入房間後顯示看房中，右上改為離開房間', async () => {
    serveMember();
    const { visit } = serveParty(party(2), { characters: [hoshino] });
    await openApp(path);
    await shown('隊伍詳情');
    fireEvent.click(button('進入房間'));
    await shown('隊伍房間');
    expect(visit.mock.calls).toEqual([[{ character_id: hoshino.id }, expect.stringMatching(KEY)]]);
    expect(screen.getByText('看房中')).toBeTruthy();
    expect(button('離開房間')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '進入房間' })).toBeNull();
  });

  it.each(['subscription.revoked', 'guild.disbanded', 'guild.member_left'] as const)(
    '房間首次回覆前收到 %s，不能沿用撤權前的詳情',
    async (event) => {
      const guild = '01a23ecd-4444-7000-8000-000000000001';
      const { state } = serveMember();
      const data = party(2, { scope: 'GUILD', guild_id: guild, note: '撤權前的集合地點' });
      const { read } = serveParty(data);
      const first = pendingResponse();
      read.mockImplementationOnce(() => first.promise);
      read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
      await openApp(path);
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(1);
      });
      socket();
      if (event === 'subscription.revoked') emit(event, { room: 'guild:' + guild }, 'account:1');
      else emit(event, { guild_id: guild, account_id: state.me.account.id }, 'guild:' + guild);
      first.resolve(HttpResponse.json(data));
      await screen.findByText('這間房已關閉或不再公開。');
      expect(read.mock.calls.length).toBeGreaterThan(1);
      expect(screen.queryByText('撤權前的集合地點')).toBeNull();
    },
  );

  it('公會隊伍不提供進入房間', async () => {
    serveMember();
    serveParty(party(2, { scope: 'GUILD' }));
    await openApp(path);
    await shown('隊伍詳情');
    expect(screen.queryByRole('button', { name: '進入房間' })).toBeNull();
  });

  it.each([
    ['GUILD', '單房訂閱直接被拒'],
    ['GUILD', '單房撤銷推播'],
    ['PUBLIC', '單房訂閱直接被拒'],
    ['PUBLIC', '單房撤銷推播'],
  ] as const)('%s %s時清除舊管理資料，重讀失敗不恢復', async (scope, event) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { read } = serveParty(
      as(
        { is_manager: true },
        {
          scope,
          ...(scope === 'GUILD' && { guild_id: '01a23ecd-4444-7000-8000-000000000001' }),
          note: '原本的私人備註',
        },
      ),
    );
    await openApp(path);
    await shown('隊伍詳情');
    expect(screen.getByText('原本的私人備註')).toBeTruthy();
    const connection = socket();
    const room = 'party:' + id;
    const request = connection.sent.find((item) => item.op === 'subscribe' && item.room === room);
    expect(request).toBeDefined();
    read.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    if (event === '單房訂閱直接被拒')
      act(() => {
        connection.receive({
          op: 'error',
          ref: request?.ref,
          code: 'ACCESS_FORBIDDEN',
          message: '',
        });
      });
    else emit('subscription.revoked', { room }, 'account:1');
    await screen.findByRole('button', { name: '重新載入' });
    expect(screen.queryByText('原本的私人備註')).toBeNull();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    expect(button('回到大廳')).toBeTruthy();
    act(() => {
      connection.emit('system.resync', {});
    });
    await advance(6000);
    expect(screen.queryByText('原本的私人備註')).toBeNull();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
  });

  it.each(['GUILD', 'PUBLIC'] as const)(
    '%s 房間重新同步後恢復訂閱，能收到新的變動',
    async (scope) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      serveMember();
      const { state } = serveParty(as({ is_member: true }, { scope, note: '同步前' }));
      const { client } = await openApp(path);
      await screen.findByText('同步前');
      const connection = socket();
      const room = 'party:' + id;
      expect(connection.partyRooms).toContain(room);
      connection.sent.length = 0;
      act(() => {
        connection.emit('system.resync', {});
      });
      await advance(6000);
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      expect(connection.partyRooms).toContain(room);
      state.party = { ...state.party, note: '同步後收到更新', revision: 2 };
      emit('party.updated', { party_id: id, revision: 2 }, room);
      await screen.findByText('同步後收到更新');
      expect(screen.queryByText('同步前')).toBeNull();
    },
  );

  it('會籍撤銷時立即收起公會房間，重讀失敗也不再顯示舊資料', async () => {
    const guild = '01a23ecd-4444-7000-8000-000000000001';
    serveMember();
    const { read } = serveParty(party(2, { scope: 'GUILD', guild_id: guild, note: '集合備註' }));
    await openApp(path);
    await shown('隊伍詳情');
    socket();
    expect(screen.getByText('集合備註')).toBeTruthy();
    const gate = pendingResponse();
    read.mockImplementation(() => gate.promise);
    emit('subscription.revoked', { room: 'guild:' + guild }, 'account:1');
    await waitFor(() => {
      expect(screen.queryByText('集合備註')).toBeNull();
    });
    gate.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
    await screen.findByRole('button', { name: '重新載入' });
    expect(screen.queryByText('狐狸拿鐵')).toBeNull();
    expect(screen.queryByText('集合備註')).toBeNull();
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    fireEvent.click(button('重新載入'));
    expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
  });

  it.each(['密碼', '隱藏', '隊員', '管理者'])(
    '五秒內重開具有%s資格的公開房，重讀失敗也不顯示舊內容',
    async (kind) => {
      serveMember();
      const { read } = serveParty(
        as(
          { is_member: kind === '隊員', is_manager: kind === '管理者' },
          {
            note: '上一次的房間備註',
            requires_password: kind === '密碼',
            status: kind === '隱藏' ? 'HIDDEN' : 'ACTIVE',
          },
        ),
      );
      const { router } = await openApp(path);
      await screen.findByText('上一次的房間備註');
      fireEvent.click(button('回到大廳'));
      await screen.findByRole('heading', { name: '所有房間' });
      const gate = pendingResponse();
      read.mockImplementation(() => gate.promise);
      await act(() => router.navigate({ to: '/parties/$partyId', params: { partyId: id } }));
      expect(screen.queryByText('上一次的房間備註')).toBeNull();
      gate.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
      await screen.findByRole('button', { name: '重新載入' });
      expect(screen.queryByText('上一次的房間備註')).toBeNull();
    },
  );

  it('公會房間重新開啟時先核對資格，不呈現剛才的快取', async () => {
    serveMember();
    const { read } = serveParty(party(2, { scope: 'GUILD', note: '會員名單' }));
    const { router } = await openApp(path);
    await shown('隊伍詳情');
    fireEvent.click(button('回到大廳'));
    await screen.findByRole('heading', { name: '所有房間' });
    const gate = pendingResponse();
    read.mockImplementation(() => gate.promise);
    await act(() => router.navigate({ to: '/parties/$partyId', params: { partyId: id } }));
    expect(screen.queryByText('會員名單')).toBeNull();
    gate.resolve(problem(404, 'PARTY_NOT_FOUND'));
    expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
  });

  it('登出再登入不顯示原公會房間，重讀失敗仍留在新帳號的畫面', async () => {
    const { state } = serveMember();
    const { read } = serveParty(party(2, { scope: 'GUILD', guild_id: 'a', note: '甲會集合地點' }));
    const { client } = await openApp(path);
    await screen.findByText('甲會集合地點');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    read.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    act(notifySessionChanged);
    await screen.findByRole('button', { name: '登入' });
    expect(client.getQueryData(['party', 'detail', id, state.me.account.id])).toBeUndefined();
    expect(screen.queryByText('甲會集合地點')).toBeNull();
    serveMember();
    act(notifySessionChanged);
    await screen.findByRole('button', { name: '重新載入' });
    expect(screen.queryByText('甲會集合地點')).toBeNull();
    expect(screen.queryByText('狐狸拿鐵')).toBeNull();
  });

  it('直接開啟網址時，回到大廳會前往首頁', async () => {
    serveParty(party(2));
    const { router } = await openApp(path);
    await shown('隊伍詳情');
    fireEvent.click(button('回到大廳'));
    expect(await screen.findByRole('heading', { name: '所有房間' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('加入', () => {
  it('列出符合的角色，不符合時說明原因而不顯示按鈕', async () => {
    serveMember({ items: [hoshino, aoi, strong] });
    serveParty(
      as({ is_visitor: true }, {}, [
        slot(3),
        slot(4, { job_class_ids: [112, 312], min_level: 130 }),
        slot(5, { job_class_ids: [232], min_level: 160 }),
      ]),
    );
    await openApp(path);
    await shown('隊伍房間');
    await waitFor(() => {
      expect(seats().slice(1)).toEqual([
        '03開放職業與等級不限加入隊伍',
        '04開放英雄或箭神 Lv.130+青嵐、雨音符合此空位加入隊伍',
        '05開放主教 Lv.160+沒有符合此條件的角色',
      ]);
    });
  });

  it('入席後標示自己的席位，其他符合的角色仍可加入', async () => {
    serveMember();
    const { join } = serveParty(as({ is_visitor: true }), { characters: [hoshino, aoi] });
    await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    expect(await screen.findByText('已入隊')).toBeTruthy();
    expect(join.mock.calls).toEqual([
      [{ character_id: hoshino.id, slot_id: slotId(5) }, expect.stringMatching(KEY)],
    ]);
    expect(seats().slice(1)).toEqual([
      '05星野凜（你的角色）Lv. 156 主教',
      '06開放職業與等級不限青嵐符合此空位加入隊伍',
    ]);
    expect(button('離開隊伍')).toBeTruthy();
  });

  it('只有一個角色而且已入隊時，空位不顯示說明與按鈕', async () => {
    serveMember({ items: [hoshino] });
    serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino)), slot(6)]));
    await openApp(path);
    await shown('隊伍房間');
    await screen.findByText('（你的角色）');
    expect(seats()[2]).toBe('06開放職業與等級不限');
  });

  it('停用的角色不能加入', async () => {
    serveMember({ items: [hoshino, { ...aoi, is_active: false }] });
    serveParty(as({ is_visitor: true }, {}, [slot(5, { job_class_ids: [112] })]));
    await openApp(path);
    await screen.findByText('沒有符合此條件的角色');
    expect(screen.queryByRole('button', { name: /加入/ })).toBeNull();
  });

  it('需審核時送出申請，該席可以取消申請並維持在房間', async () => {
    serveMember();
    const { apply } = serveParty(as({ is_visitor: true }, { requires_approval: true }), {
      characters: [hoshino],
    });
    await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 6 席' }));
    expect(await screen.findByText('申請已送出')).toBeTruthy();
    expect(apply.mock.calls[0]?.[0]).toEqual({
      character_id: hoshino.id,
      preferred_slot_id: slotId(6),
    });
    expect(seats()[2]).toBe('06開放職業與等級不限申請已送出取消申請');
    expect(button('取消申請，第 6 席').disabled).toBe(false);
    // 其他角色仍可以申請另一席，已送出的角色不再列入。
    expect(seats()[1]).toBe('05開放職業與等級不限加入申請');
    expect(button('離開房間')).toBeTruthy();
  });

  it('席位剛被佔用時說明原因並更新席位', async () => {
    serveMember();
    const { join, state } = serveParty(as({ is_visitor: true }), { characters: [hoshino] });
    join.mockImplementationOnce(() => {
      state.party = {
        ...state.party,
        slots: state.party.slots.map((item) =>
          item.slot_order === 5 ? { ...item, ...mine({ ...amane, id: 'x', name: '晴天' }) } : item,
        ),
      };
      return problem(409, 'PARTY_SLOT_OCCUPIED');
    });
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    expect((await screen.findByRole('alert')).textContent).toBe('這個空位剛有人加入，請重新選擇。');
    await waitFor(() => {
      expect(seats()[1]).toContain('晴天');
    });
  });

  it('連線中斷後重按同一席沿用冪等鍵，改按其他席換新', async () => {
    serveMember();
    const { join } = serveParty(as({ is_visitor: true }), { characters: [hoshino] });
    join.mockImplementation(() => HttpResponse.error());
    await openApp(path);
    for (const [count, order] of [5, 5, 6].entries()) {
      const name = `加入隊伍，第 ${String(order)} 席`;
      await screen.findByRole('button', { name });
      await waitFor(() => {
        expect(button(name).disabled).toBe(false);
      });
      fireEvent.click(button(name));
      await waitFor(() => {
        expect(join).toHaveBeenCalledTimes(count + 1);
      });
    }
    const keys = join.mock.calls.map(([, key]) => key);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('已驗證密碼的房間申請時仍要求密碼，輸入後送出', async () => {
    serveMember();
    const both = { requires_password: true, requires_approval: true };
    const { apply } = serveParty(as({ is_visitor: true }, both), { characters: [hoshino] });
    apply.mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 5 席' }));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    expect(await screen.findByText('申請已送出')).toBeTruthy();
    expect(apply.mock.calls[1]?.[0]).toEqual({
      character_id: hoshino.id,
      preferred_slot_id: slotId(5),
      password: '1234',
    });
  });

  it('操作太頻繁時倒數，期間不能再加入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { join } = serveParty(as({ is_visitor: true }), { characters: [hoshino] });
    join.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    expect(await screen.findByText('30 秒後可重試')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('操作太頻繁，請稍後再試');
    expect(button('加入隊伍，第 5 席').disabled).toBe(true);
    await advance(30_000);
    fireEvent.click(button('加入隊伍，第 5 席'));
    expect(await screen.findByText('已入隊')).toBeTruthy();
  });

  it('入隊後房間密碼變更時，其他角色輸入新密碼就能加入', async () => {
    serveMember();
    const { join } = serveParty(
      as({ is_member: true }, { requires_password: true }, [slot(5, mine(hoshino)), slot(6)]),
      { characters: [hoshino, aoi] },
    );
    const accept = join.getMockImplementation();
    join.mockImplementation((body, key) =>
      body.password === '1234' && accept
        ? accept(body, key)
        : problem(403, 'PARTY_PASSWORD_REQUIRED'),
    );
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 6 席' }));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(seats()[2]).toContain('青嵐');
    const [first, second] = join.mock.calls;
    expect(first?.[0]).toEqual({ character_id: aoi.id, slot_id: slotId(6) });
    expect(second?.[0]).toEqual({
      character_id: aoi.id,
      slot_id: slotId(6),
      password: '1234',
    });
    expect(second?.[1]).not.toBe(first?.[1]);
  });
});

describe('密碼送出被限流', () => {
  function confirm() {
    return dialog('請輸入房間密碼').getByRole<HTMLButtonElement>('button', { name: /確認|秒後/ });
  }

  /** 在已開啟的視窗送出密碼，被限流後取消。 */
  async function submitAndCancel() {
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(confirm());
    await dialog('請輸入房間密碼').findByRole('alert');
    fireEvent.click(dialog('請輸入房間密碼').getByRole('button', { name: '取消' }));
  }

  async function stillWaiting() {
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    expect(confirm().textContent).toMatch(/^(600|59\d) 秒後可重試$/);
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '5678' } });
    expect(confirm().disabled).toBe(true);
  }

  it('直接開啟密碼房後取消，仍可從大廳進入，重開視窗仍倒數', async () => {
    serveMember();
    const { visit } = serveParty(party(2, { requires_password: true }), {
      characters: [hoshino],
      password: '1234',
    });
    visit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 600));
    await openApp(path);
    await submitAndCancel();
    await enterFromLobby();
    await stillWaiting();
  });

  it('看房中仍可離開房間，再次申請時視窗仍倒數', async () => {
    serveMember();
    const both = { requires_password: true, requires_approval: true };
    const { apply, exit } = serveParty(as({ is_visitor: true }, both), { characters: [hoshino] });
    apply
      .mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'))
      .mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 600))
      .mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    const { router } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 5 席' }));
    await submitAndCancel();
    expect(button('離開房間').disabled).toBe(false);
    fireEvent.click(button('加入申請，第 5 席'));
    await stillWaiting();
    fireEvent.click(dialog('請輸入房間密碼').getByRole('button', { name: '取消' }));
    fireEvent.click(button('離開房間'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(exit).toHaveBeenCalledTimes(1);
  });
});

describe('沒有目前角色的密碼房', () => {
  it('直接開啟時在大廳說明要先選擇目前角色，不要求密碼', async () => {
    serveMember({ current: null });
    const { visit } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    const { router } = await openApp(path);
    expect(await screen.findByText('請先從帳號選單選擇目前角色。')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.pointerEnter(await screen.findByRole('button', { name: /菇菇練等/ }), {
      pointerType: 'mouse',
    });
    expect(screen.getByRole('region', { name: '隊伍詳情' })).toBeTruthy();
    expect(screen.getByText('請先從帳號選單選擇目前角色。')).toBeTruthy();
    expect(visit).not.toHaveBeenCalled();
  });
});

describe('離開', () => {
  it('離開看房取得鎖前已重讀確認關房，作廢待送操作', async () => {
    serveMember();
    const { exit, state } = serveParty(as({ is_visitor: true }));
    const { client } = await openApp(path);
    await shown('隊伍房間');
    const gate = pendingResponse();
    const request = navigator.locks.request.bind(navigator.locks);
    const lock = vi
      .spyOn(navigator.locks, 'request')
      .mockImplementationOnce(async (name, options, run) => {
        await gate.promise;
        return request(name, options, run);
      });
    fireEvent.click(button('離開房間'));
    await waitFor(() => {
      expect(lock).toHaveBeenCalledOnce();
    });
    state.party = { ...state.party, status: 'CLOSED', revision: 2 };
    await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', id] }));
    await shown('隊伍已關閉');
    gate.resolve(new HttpResponse());
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(exit).not.toHaveBeenCalled();
  });

  it.each(['離開房間', '關閉房間'])(
    '%s沒收到回覆後再次核對失敗，身分恢復後沿用原鍵',
    async (action) => {
      const { state } = serveMember();
      const closing = action === '關閉房間';
      const { close, exit } = serveParty(
        closing
          ? {
              ...as({ is_member: true, is_manager: true }),
              slots: [slot(1, mine(hoshino, { role: 'LEADER' })), slot(5)],
            }
          : as({ is_visitor: true }),
      );
      const send = closing ? close : exit;
      send.mockImplementationOnce(() => HttpResponse.error());
      const { client } = await openApp(path);
      await shown('隊伍房間');
      function submit() {
        if (!screen.queryByRole('dialog')) fireEvent.click(button(action));
        if (closing) fireEvent.click(dialog(action).getByRole('button', { name: action }));
      }
      submit();
      await waitFor(() => {
        expect(send).toHaveBeenCalledOnce();
        expect(client.isMutating()).toBe(0);
      });
      const me = vi.fn<() => Response>(() => HttpResponse.json(state.me));
      me.mockImplementationOnce(() => HttpResponse.error());
      server.use(http.get(base + '/me', () => me()));
      submit();
      await waitFor(() => {
        expect(me).toHaveBeenCalled();
        expect(client.isMutating()).toBe(0);
        expect(screen.queryByRole('heading', { name: '隊伍房間' })).toBeNull();
      });
      expect(send).toHaveBeenCalledOnce();
      await act(() => client.refetchQueries({ queryKey: ['identity', 'me'] }));
      await shown('隊伍房間');
      submit();
      await waitFor(() => {
        expect(send).toHaveBeenCalledTimes(2);
      });
      expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    },
  );

  it.each([
    ['離開房間', '離頁'],
    ['離開房間', '待審撤銷'],
    ['關閉房間', '離頁'],
    ['離開房間', '撤銷'],
    ['關閉房間', '撤銷'],
    ['離開房間', '關房通知'],
    ['關閉房間', '關房通知'],
  ])('%s核對中遇到%s，保留事件直到送出', async (action, event) => {
    serveMember();
    const closing = action === '關閉房間';
    const { exit, close, state } = serveParty(
      closing
        ? {
            ...as({ is_manager: true, is_member: true }),
            slots: [slot(1, mine(hoshino, { role: 'LEADER' })), slot(5)],
          }
        : as(event === '待審撤銷' ? { has_pending_application: true } : { is_visitor: true }),
    );
    const { client, router } = await openApp(path);
    await shown('隊伍房間');
    socket();
    const me = client.getQueryData<object>(['identity', 'me']);
    const gate = pendingResponse();
    const check = vi.fn(async () => (await gate.promise).clone());
    server.use(http.get(base + '/me', check));
    fireEvent.click(button(action));
    if (closing) fireEvent.click(dialog(action).getByRole('button', { name: action }));
    await waitFor(() => {
      expect(check).toHaveBeenCalled();
    });
    expect(exit).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    if (event === '離頁') await act(() => router.navigate({ to: '/' }));
    else if (event === '待審撤銷')
      emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
    else {
      state.party = { ...state.party, status: 'CLOSED', revision: 2 };
      emit('party.closed', { party_id: id, revision: 2 });
      if (event === '撤銷') emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
      else if (closing) close.mockImplementationOnce(() => problem(404, 'PARTY_NOT_FOUND'));
    }
    const refreshing = client.isFetching({ queryKey: ['party', 'detail', id] });
    gate.resolve(HttpResponse.json(me));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    if (event === '關房通知') {
      expect(refreshing).toBeGreaterThan(0);
      expect(closing ? close : exit).toHaveBeenCalledOnce();
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/');
      });
      expect(screen.queryByRole('alert')).toBeNull();
      return;
    }
    expect(exit).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    if (event === '待審撤銷') {
      expect(router.state.location.pathname).toBe(path);
      expect(button('離開房間')).toBeTruthy();
    }
  });

  it.each(['離開房間', '關閉房間'])('%s送出前才發現換人，不替新帳號送出', async (action) => {
    serveMember();
    const closing = action === '關閉房間';
    const { exit, close } = serveParty(
      closing
        ? {
            ...as({ is_manager: true, is_member: true }),
            slots: [slot(1, mine(hoshino, { role: 'LEADER' })), slot(5)],
          }
        : as({ is_visitor: true }),
    );
    const { client, router } = await openApp(path);
    await shown('隊伍房間');
    const check = vi.fn(() => HttpResponse.json(otherAccount));
    server.use(http.get(base + '/me', () => check()));
    fireEvent.click(button(action));
    if (closing) fireEvent.click(dialog(action).getByRole('button', { name: action }));
    await waitFor(() => {
      expect(
        check.mock.calls.length + exit.mock.calls.length + close.mock.calls.length,
      ).toBeGreaterThan(0);
      expect(client.isMutating()).toBe(0);
    });
    expect(exit).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(check).toHaveBeenCalled();
    expect(router.state.location.pathname).toBe(path);
  });

  it('看房中離開房間後回到大廳', async () => {
    serveMember();
    const { exit } = serveParty(as({ is_visitor: true }));
    const { router } = await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(button('離開房間'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(exit.mock.calls).toEqual([[expect.stringMatching(KEY)]]);
  });

  it('離開房間失敗時留在房間說明原因', async () => {
    serveMember();
    const { exit } = serveParty(as({ is_visitor: true }));
    exit.mockImplementationOnce(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    const { router } = await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(button('離開房間'));
    expect((await screen.findByRole('alert')).textContent).toBe('伺服器發生錯誤，請稍後再試');
    expect(router.state.location.pathname).toBe(path);
  });

  it('離開房間操作太頻繁時倒數，期間不能再送出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { exit } = serveParty(as({ is_visitor: true }));
    exit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    const { router } = await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(button('離開房間'));
    expect(await screen.findByText('30 秒後可重試')).toBeTruthy();
    expect(button('離開房間').disabled).toBe(true);
    await advance(30_000);
    fireEvent.click(button('離開房間'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('離開房間被限流後回到大廳，快速加入仍倒數', async () => {
    serveMember();
    const { exit } = serveParty(as({ is_visitor: true }));
    exit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 600));
    const { router } = await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(button('離開房間'));
    await screen.findByText(/秒後可重試/);
    fireEvent.click(button('房間'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    const waiting = await screen.findByRole<HTMLButtonElement>('button', {
      name: /^(600|59\d) 秒後可重試$/,
    });
    expect(waiting.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: '快速加入' })).toBeNull();
  });

  it('加入失敗後離開房間也失敗時，說明最近一次的原因', async () => {
    serveMember();
    const { join, exit } = serveParty(as({ is_visitor: true }), { characters: [hoshino] });
    join.mockImplementationOnce(() => problem(409, 'PARTY_ACTIVITY_CONFLICT'));
    exit.mockImplementationOnce(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await openApp(path);
    await shown('隊伍房間');
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    await screen.findByText('你已有角色在其他即時隊伍，請先離開那支隊伍。');
    fireEvent.click(button('離開房間'));
    expect(await screen.findByText('伺服器發生錯誤，請稍後再試')).toBeTruthy();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // 換成另一個操作後，先前的原因不再顯示。
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    await screen.findByText('已入隊');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('加入失敗後改為離隊時，不再顯示先前的原因', async () => {
    serveMember();
    const { join } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino)), slot(6)]), {
      characters: [hoshino, aoi],
    });
    join.mockImplementationOnce(() => problem(409, 'PARTY_SLOT_CLOSED'));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 6 席' }));
    await screen.findByRole('alert');
    fireEvent.click(button('離開隊伍'));
    await screen.findByRole('dialog', { name: '離開隊伍' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('只有一個角色在隊時確認後離隊，恢復看房', async () => {
    serveMember();
    const { leave } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino)), slot(6)]), {
      characters: [hoshino],
    });
    await openApp(path);
    await screen.findByText('（你的角色）');
    fireEvent.click(button('離開隊伍'));
    expect(dialog('離開隊伍').getByText('確定要讓這個角色離開隊伍嗎？')).toBeTruthy();
    expect(dialog('離開隊伍').getByText('星野凜')).toBeTruthy();
    expect(leave).not.toHaveBeenCalled();
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    expect(await screen.findByText('看房中')).toBeTruthy();
    expect(leave.mock.calls).toEqual([['character_id=' + hoshino.id, expect.stringMatching(KEY)]]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('多個角色在隊時選擇要離隊的角色，預設目前角色', async () => {
    serveMember();
    const slots = [slot(4, mine(aoi)), slot(5, mine(hoshino)), slot(6)];
    const { leave } = serveParty(as({ is_member: true }, {}, slots), {
      characters: [hoshino, aoi],
    });
    await openApp(path);
    expect(await screen.findAllByText('（你的角色）')).toHaveLength(2);
    fireEvent.click(button('離開隊伍'));
    const options = dialog('離開隊伍').getAllByRole<HTMLInputElement>('radio');
    expect(options.map((option) => option.closest('label')?.textContent)).toEqual([
      '星星野凜Lv. 156 主教',
      '青青嵐Lv. 178 英雄',
      '全部角色',
    ]);
    expect(options[0]?.checked).toBe(true);
    fireEvent.click(dialog('離開隊伍').getByRole('radio', { name: /青嵐/ }));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(leave.mock.calls[0]?.[0]).toBe('character_id=' + aoi.id);
    expect(screen.getByText('已入隊')).toBeTruthy();
  });

  it('選擇全部角色時一次離隊', async () => {
    serveMember();
    const slots = [slot(4, mine(aoi)), slot(5, mine(hoshino))];
    const { leave } = serveParty(as({ is_member: true }, {}, slots), {
      characters: [hoshino, aoi],
    });
    await openApp(path);
    expect(await screen.findAllByText('（你的角色）')).toHaveLength(2);
    fireEvent.click(button('離開隊伍'));
    fireEvent.click(dialog('離開隊伍').getByRole('radio', { name: '全部角色' }));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    expect(await screen.findByText('看房中')).toBeTruthy();
    expect(leave.mock.calls[0]?.[0]).toBe('all=true');
  });

  it('隊長不能離隊，沒有離開隊伍，另有角色在隊時從該列移除', async () => {
    serveMember();
    const lead = slot(1, mine(hoshino, { role: 'LEADER' }));
    const { state } = serveParty({
      ...as({ is_member: true, is_manager: true }),
      slots: [lead, slot(5)],
    });
    await openApp(path);
    await screen.findByText('（你的角色）');
    expect(screen.queryByRole('button', { name: '離開隊伍' })).toBeNull();
    state.party = { ...state.party, revision: 2, slots: [lead, slot(5, mine(aoi))] };
    socket();
    emit('party.member_joined', { party_id: id, revision: 2 });
    fireEvent.click(await screen.findByRole('button', { name: '移除青嵐' }));
    expect(dialog('移除分身').getByText('青嵐')).toBeTruthy();
    expect(dialog('移除分身').queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: '離開隊伍' })).toBeNull();
  });

  it('角色清單讀取失敗時仍可離隊', async () => {
    const { list } = serveMember();
    list.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    const { leave } = serveParty(as({ is_member: true }, {}, [slot(5, mine(aoi))]), {
      characters: [aoi],
    });
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    expect(dialog('離開隊伍').getByText('確定要讓你的角色都離開隊伍嗎？')).toBeTruthy();
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    expect(await screen.findByText('看房中')).toBeTruthy();
    expect(leave.mock.calls[0]?.[0]).toBe('all=true');
  });

  it('離隊被限流後取消，房間頁繼續倒數，期間不能加入或離隊', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { leave } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino)), slot(6)]), {
      characters: [hoshino, aoi],
    });
    leave.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openApp(path);
    await screen.findByRole('button', { name: '加入隊伍，第 6 席' });
    fireEvent.click(button('離開隊伍'));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    await dialog('離開隊伍').findByRole('button', { name: '30 秒後可重試' });
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('30 秒後可重試')).toBeTruthy();
    expect(button('離開隊伍').disabled).toBe(true);
    expect(button('加入隊伍，第 6 席').disabled).toBe(true);
    await advance(30_000);
    expect(screen.queryByText('30 秒後可重試')).toBeNull();
    fireEvent.click(button('離開隊伍'));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(leave).toHaveBeenCalledTimes(2);
  });

  it('離隊時角色早已不在隊，收起視窗後在房間頁說明，送出期間不能重複按', async () => {
    serveMember();
    const { leave } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]), {
      characters: [hoshino],
    });
    const gate = pendingResponse();
    leave.mockImplementationOnce(() => gate.promise);
    await openApp(path);
    await screen.findByText('（你的角色）');
    fireEvent.click(button('離開隊伍'));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    const sending = await dialog('離開隊伍').findByRole<HTMLButtonElement>('button', {
      name: '處理中…',
    });
    expect(sending.disabled).toBe(true);
    gate.resolve(problem(404, 'PARTY_MEMBER_NOT_FOUND'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect((await screen.findByRole('alert')).textContent).toBe('這個角色已經不在隊伍中。');
    expect(leave).toHaveBeenCalledTimes(1);
  });
});

describe('關閉房間', () => {
  const lead = slot(1, mine(hoshino, { role: 'LEADER' }));

  /** 以隊長身分開啟房間。 */
  async function openAsLeader(overrides: Partial<Party> = {}) {
    serveMember();
    const served = serveParty({
      ...as({ is_member: true, is_manager: true }, overrides),
      slots: [lead, slot(5)],
    });
    const app = await openApp(path);
    await screen.findByText('（你的角色）');
    return { ...served, ...app };
  }

  function confirmClose() {
    fireEvent.click(button('關閉房間'));
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '關閉房間' }));
  }

  it('其他分頁持鎖時不送出關房', async () => {
    const { close } = await openAsLeader();
    vi.spyOn(navigator.locks, 'request').mockImplementationOnce((_name, _options, run) =>
      Promise.resolve(run(null)),
    );
    confirmClose();
    await screen.findByText('其他分頁正在處理操作，請稍後再試。');
    expect(close).not.toHaveBeenCalled();
  });

  it.each(['關房核對', '在隊清單'])('%s尚未完成時已釋放跨分頁鎖', async (waiting) => {
    const { close, read, router, state } = await openAsLeader();
    const gate = pendingResponse();
    const pending = vi.fn(async () => (await gate.promise).clone());
    const checking = waiting === '關房核對';
    if (checking) {
      close.mockImplementationOnce(() => problem(404, 'PARTY_NOT_FOUND'));
      read.mockImplementation(pending);
    } else
      server.use(
        http.get(base + '/parties', ({ request }) =>
          new URL(request.url).searchParams.get('mine') === 'true' ? pending() : undefined,
        ),
      );
    const request = navigator.locks.request.bind(navigator.locks);
    const released = vi.fn();
    vi.spyOn(navigator.locks, 'request').mockImplementationOnce((name, options, run) =>
      request(name, options, run).finally(released),
    );
    try {
      confirmClose();
      await waitFor(() => {
        expect(pending).toHaveBeenCalled();
        expect(released).toHaveBeenCalledOnce();
      });
      if (checking) expect(router.state.location.pathname).toBe(path);
      else
        await waitFor(() => {
          expect(router.state.location.pathname).toBe('/');
        });
    } finally {
      gate.resolve(
        HttpResponse.json(
          checking ? { ...state.party, status: 'CLOSED' } : { items: [], next_cursor: null },
        ),
      );
    }
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(close).toHaveBeenCalledOnce();
  });

  it.each(['同帳號', '換帳號', '離開原房'])(
    '關房成功早於身分核對，%s時才決定是否返回大廳',
    async (situation) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { close, client, router } = await openAsLeader();
      const me = client.getQueryData<object>(['identity', 'me']);
      const gate = pendingResponse();
      const check = pendingResponse();
      close.mockImplementationOnce(() => gate.promise);
      confirmClose();
      await waitFor(() => {
        expect(close).toHaveBeenCalledOnce();
      });
      server.use(http.get(base + '/me', async () => (await check.promise).clone()));
      act(notifySessionChanged);
      await waitFor(() => {
        expect(client.getQueryData(['identity', 'me'])).toBeUndefined();
      });
      gate.resolve(new HttpResponse(null, { status: 204 }));
      await advance(200);
      expect(router.state.location.pathname).toBe(path);
      if (situation === '離開原房')
        act(() => {
          router.history.push('/nowhere');
        });
      check.resolve(HttpResponse.json(situation === '換帳號' ? otherAccount : me));
      await advance(1000);
      await waitFor(() => {
        if (situation !== '離開原房')
          expect(client.getQueryData(['identity', 'me'])).toEqual(
            situation === '換帳號' ? otherAccount : me,
          );
        expect(router.state.location.pathname).toBe(
          situation === '同帳號' ? '/' : situation === '換帳號' ? path : '/nowhere',
        );
      });
      expect(close).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ['PUBLIC', '同帳號'],
    ['GUILD', '同帳號'],
    ['PUBLIC', '換帳號'],
  ] as const)('%s 關房已送出後先收到單房撤銷，%s時只處理原本帳號的成功回覆', async (scope, who) => {
    const { close, router, state, client, read } = await openAsLeader({ scope });
    socket();
    const gate = pendingResponse();
    close.mockImplementationOnce(() => gate.promise);
    confirmClose();
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    const recheck = pendingResponse();
    read.mockImplementation(() => recheck.promise);
    emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    state.party = { ...state.party, status: 'CLOSED', revision: 2 };
    recheck.resolve(HttpResponse.json(state.party));
    await waitFor(() => {
      const details = client.getQueriesData<Party>({ queryKey: ['party', 'detail', id] });
      expect(details.some(([, room]) => room?.status === 'CLOSED')).toBe(true);
    });
    // 結果還沒回來，不把自己的操作當成房間被關閉。
    expect(screen.queryByText('隊伍已關閉')).toBeNull();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    if (who === '換帳號') {
      server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
      await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
      await waitFor(() => {
        expect(client.getQueryData(['identity', 'me'])).toEqual(otherAccount);
      });
    }
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(who === '同帳號' ? '/' : path);
    });
    expect(close).toHaveBeenCalledOnce();
  });

  it('隊長確認後關閉一次，回到大廳；取消時不送出', async () => {
    const { close, router } = await openAsLeader();
    fireEvent.click(button('關閉房間'));
    expect(dialog('關閉房間').getByText('確定要關閉這間房嗎？關閉後無法重新開啟。')).toBeTruthy();
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(close).not.toHaveBeenCalled();
    confirmClose();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(close.mock.calls).toEqual([[expect.stringMatching(KEY)]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('隊長的其他角色也在隊時，移除該角色與關閉房間都能使用', async () => {
    serveMember();
    serveParty({
      ...as({ is_member: true, is_manager: true }),
      slots: [lead, slot(5, mine(aoi))],
    });
    await openApp(path);
    expect(await screen.findByRole('button', { name: '移除青嵐' })).toBeTruthy();
    expect(button('關閉房間')).toBeTruthy();
  });

  it.each([
    ['一般隊員', { is_member: true }, {}],
    ['已關閉的房間', { is_member: true, is_manager: true }, { status: 'CLOSED' }],
  ] as const)('%s不顯示關閉房間', async (_, viewer, overrides) => {
    serveMember();
    serveParty(as(viewer, overrides, [slot(5, mine(hoshino))]));
    await openApp(path);
    await screen.findByText('（你的角色）');
    expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
  });

  it('連線中斷後重送沿用冪等鍵，視窗說明原因', async () => {
    const { close, router } = await openAsLeader();
    close.mockImplementationOnce(() => HttpResponse.error());
    confirmClose();
    expect((await dialog('關閉房間').findByRole('alert')).textContent).toBe(
      '無法連線到伺服器，請確認網路後再試',
    );
    expect(router.state.location.pathname).toBe(path);
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '關閉房間' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(close).toHaveBeenCalledTimes(2);
    expect(close.mock.calls[1]).toEqual(close.mock.calls[0]);
  });

  it('確認時房間已經在別處關閉，直接回到大廳，不說明失敗', async () => {
    const { close, state, router } = await openAsLeader();
    close.mockImplementationOnce(() => {
      // 關閉時仍在隊的成員，之後還能讀到已關閉的房間。
      state.party = { ...state.party, status: 'CLOSED' };
      return problem(404, 'PARTY_NOT_FOUND');
    });
    // 回到大廳之前不先變成已關閉的房間。
    const ended = vi.fn();
    const observer = new MutationObserver(() => {
      if (screen.queryByText('隊伍已關閉')) ended();
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    confirmClose();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    observer.disconnect();
    expect(ended).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/已關閉/)).toBeNull();
  });

  it('確認時房間已經看不到，視為已關閉並回到大廳', async () => {
    const { close, read, router } = await openAsLeader();
    close.mockImplementationOnce(() => {
      read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(screen.queryByText(/已關閉/)).toBeNull();
  });

  it.each([403, 404])('關房回 %i 確認已失去管理權，只重讀一次並撤下管理操作', async (status) => {
    const { close, read, state, router, client } = await openAsLeader();
    const later = vi.fn(() => limited());
    const check = vi.fn(() =>
      HttpResponse.json({ ...state.party, viewer: as({ is_member: true }).viewer }),
    );
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(check).mockImplementation(later);
      return status === 404 ? problem(404, 'PARTY_NOT_FOUND') : problem(403, 'ACCESS_FORBIDDEN');
    });
    confirmClose();
    expect((await screen.findByText('你已不是房主。')).getAttribute('role')).toBe('alert');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(check).toHaveBeenCalledOnce();
    expect(later).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe(path);
    expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    expect(screen.getByText('已入隊')).toBeTruthy();
  });

  it('關房後核對詳情回 403，後續讀取被限流時不再顯示受保護的房間', async () => {
    const { close, read } = await openAsLeader({ requires_password: true, note: '受保護的備註' });
    await screen.findByText('受保護的備註');
    const rejected = vi.fn(() => problem(403, 'ACCESS_FORBIDDEN'));
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(rejected).mockImplementation(() => limited());
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    await waitFor(() => {
      expect(rejected).toHaveBeenCalledOnce();
      expect(screen.queryByText('受保護的備註')).toBeNull();
      expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    });
  });

  it('關房後核對詳情被拒，晚到的舊詳情不能恢復受限內容與管理操作', async () => {
    const { close, read, state, client } = await openAsLeader({
      requires_password: true,
      note: '原本受保護的備註',
    });
    await screen.findByText('原本受保護的備註');
    const gate = pendingResponse();
    const background = vi.fn(() => gate.promise);
    read.mockImplementationOnce(background);
    const queryKey = ['party', 'detail', id];
    const cache = client.getQueryCache();
    const detail = cache.find<Party>({ queryKey, exact: false, type: 'active' });
    expect(detail?.state.data?.viewer.is_manager).toBe(true);
    const previous = client.invalidateQueries({ queryKey });
    await waitFor(() => {
      expect(background).toHaveBeenCalledOnce();
    });
    const rejected = vi.fn(() => problem(403, 'ACCESS_FORBIDDEN'));
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(rejected).mockImplementation(() => limited());
      return problem(404, 'PARTY_NOT_FOUND');
    });
    // 在查詢撤下內容後、畫面重新渲染前送達先前的成功回覆。
    const stop = cache.subscribe(({ query }) => {
      if (query === detail && !query.state.data) {
        stop();
        gate.resolve(HttpResponse.json({ ...state.party, note: '晚到的受保護備註' }));
      }
    });
    confirmClose();
    await waitFor(() => {
      expect(rejected).toHaveBeenCalledOnce();
      expect(screen.queryByText('原本受保護的備註')).toBeNull();
    });
    await act(() => previous);
    await waitFor(() => {
      expect(client.isFetching({ queryKey })).toBe(0);
    });
    expect(detail?.state.data?.note).not.toBe('晚到的受保護備註');
    expect(detail?.state.data?.viewer.is_manager).not.toBe(true);
    expect(screen.getByRole('button', { name: '回到大廳' })).toBeTruthy();
    expect(screen.queryByText('晚到的受保護備註')).toBeNull();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
  });

  it('關房後核對已不在隊，不再顯示舊席位或入隊資格', async () => {
    const { close, read, router } = await openAsLeader();
    const current = as({}, { note: '核對後的公開備註' });
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(() => HttpResponse.json(current));
      read.mockImplementation(() => limited());
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    await screen.findByText('你已不是房主。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe(path);
    expect(screen.queryByText('已入隊')).toBeNull();
    expect(screen.queryByText('（你的角色）')).toBeNull();
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    expect(screen.getByText('核對後的公開備註')).toBeTruthy();
  });

  it.each(['舊詳情', '拒絕', '找不到', '已關閉'])(
    '關房後的重讀被較新的一次取代，晚到的%s不覆蓋新資格',
    async (response) => {
      const { close, read, state, client } = await openAsLeader();
      const gate = pendingResponse();
      const check = vi.fn(() => gate.promise);
      const latest = { ...state.party, note: '最新的房間備註' };
      close.mockImplementationOnce(() => problem(404, 'PARTY_NOT_FOUND'));
      read
        .mockImplementationOnce(check)
        .mockImplementationOnce(() => HttpResponse.json(latest))
        .mockImplementation(() => limited());
      confirmClose();
      await waitFor(() => {
        expect(check).toHaveBeenCalledOnce();
      });
      await act(() => restartQueries(client, { queryKey: ['party', 'detail', id] }));
      await screen.findByText('最新的房間備註');
      if (response === '拒絕') gate.resolve(problem(403, 'ACCESS_FORBIDDEN'));
      else if (response === '找不到') gate.resolve(problem(404, 'PARTY_NOT_FOUND'));
      else
        gate.resolve(
          HttpResponse.json(response === '已關閉' ? as({}, { status: 'CLOSED' }) : as({})),
        );
      await waitFor(() => {
        expect(client.isMutating() + client.isFetching()).toBe(0);
      });
      expect(screen.getByRole('alert').textContent).toBe('無法確認房間是否已關閉，請稍後再試。');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByText('最新的房間備註')).toBeTruthy();
      expect(button('編輯房間')).toBeTruthy();
    },
  );

  it.each(['換帳號', '撤銷單房資格'])('關房核對期間%s不恢復原本的資格', async (change) => {
    const { close, read, state, client } = await openAsLeader({ requires_password: true });
    socket();
    const gate = pendingResponse();
    const check = vi.fn(() => gate.promise);
    close.mockImplementationOnce(() => problem(404, 'PARTY_NOT_FOUND'));
    read.mockImplementationOnce(check).mockImplementation(() => limited());
    confirmClose();
    await waitFor(() => {
      expect(check).toHaveBeenCalledOnce();
    });
    if (change === '換帳號') {
      server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
      await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    } else {
      emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
    }
    await waitFor(() => {
      expect(screen.queryByText('（你的角色）')).toBeNull();
    });
    gate.resolve(HttpResponse.json({ ...state.party, note: '已作廢的詳情' }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    const rooms = client.getQueriesData<Party>({ queryKey: ['party', 'detail', id] });
    expect(rooms.some(([, room]) => room?.note === '已作廢的詳情')).toBe(false);
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
  });

  it('確認時已經不是房主，房間還開著時不當成已關閉', async () => {
    const { close, state, router } = await openAsLeader();
    close.mockImplementationOnce(() => {
      state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    expect((await screen.findByRole('alert')).textContent).toBe('你已不是房主。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe(path);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
    });
    // 之後仍會收到房間的變動。
    socket();
    state.party = { ...state.party, status: 'HIDDEN', revision: 9 };
    emit('party.updated', { party_id: id, revision: 9 });
    expect(await screen.findByText('閒置')).toBeTruthy();
  });

  it('公開的房間確認時已經不是房主，也關閉視窗並說明', async () => {
    const { close, state, router } = await openAsLeader();
    close.mockImplementationOnce(() => {
      state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
      return problem(403, 'ACCESS_FORBIDDEN');
    });
    confirmClose();
    expect((await screen.findByRole('alert')).textContent).toBe('你已不是房主。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe(path);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
    });
  });

  it.each([429, 503])('關閉後核對現況遇到 %i 時，倒數期間停止重讀房間', async (status) => {
    const { close, read, client } = await openAsLeader();
    const check = vi.fn(() => {
      const response = problem(
        status,
        status === 429 ? 'REQUEST_RATE_LIMITED' : 'SYSTEM_SHUTTING_DOWN',
      );
      response.headers.set('Retry-After', '30');
      return response;
    });
    close.mockImplementationOnce(() => {
      read.mockImplementation(check);
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    await screen.findByRole('button', { name: /秒後可重試/ });
    expect(screen.getByText('無法確認房間是否已關閉，請稍後再試。')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(check).toHaveBeenCalledOnce();
    expect(client.getQueryData(['party', 'write-retry-at'])).toBeUndefined();
  });

  it('關閉被拒絕後讀不到房間的現況時說明無法確認，重新載入後可以再試一次', async () => {
    const { close, read, router } = await openAsLeader();
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    await screen.findByText('無法確認房間是否已關閉，請稍後再試。');
    expect(router.state.location.pathname).toBe(path);
    fireEvent.click(button('重新載入'));
    await screen.findByText('（你的角色）');
    confirmClose();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('操作太頻繁時倒數，期間不能再送出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { close } = await openAsLeader();
    close.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    confirmClose();
    const wait = await dialog('關閉房間').findByRole<HTMLButtonElement>('button', {
      name: '30 秒後可重試',
    });
    expect(wait.disabled).toBe(true);
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '取消' }));
    expect(button('關閉房間').disabled).toBe(true);
    await advance(30_000);
    expect(button('關閉房間').disabled).toBe(false);
  });

  it('送出期間收到房間關閉的事件時不重讀，回到大廳後不顯示房間已關閉', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { close, read, router } = await openAsLeader();
    const gate = pendingResponse();
    close.mockImplementationOnce(() => gate.promise);
    socket();
    await advance(100);
    const before = read.mock.calls.length;
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    confirmClose();
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    emit('party.closed', { party_id: id, revision: 2 });
    await advance(100);
    expect(read).toHaveBeenCalledTimes(before);
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(screen.queryByText(/已關閉/)).toBeNull();
  });
});

describe('讀不到房間', () => {
  it('網址不是有效的房間編號時顯示 404，不送出請求', async () => {
    const read = vi.fn(() => problem(422, 'REQUEST_VALIDATION_FAILED'));
    server.use(http.get(base + '/parties/:id', read));
    await openApp('/parties/not-a-room');
    expect(await screen.findByRole('heading', { name: '找不到這個頁面' })).toBeTruthy();
    expect(read).not.toHaveBeenCalled();
  });

  function passwordDialog() {
    return screen.queryByRole('dialog', { name: '請輸入房間密碼' });
  }

  function submitPassword() {
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
  }

  it('公會清單確認會籍消失時，稍後才到的舊詳情改為重讀，不顯示舊內容', async () => {
    serveMember();
    const guild = {
      id: '01a23ecd-4444-7000-8000-000000000001',
      name: '晨曦',
      my_role: 'MEMBER',
      joined_at: '2026-12-18T08:00:00Z',
    };
    const mine = vi.fn(() => HttpResponse.json({ items: [guild], next_cursor: null }));
    server.use(http.get(base + '/me/guilds', () => mine()));
    const gate = pendingResponse();
    const { read } = serveParty(party(2));
    read
      .mockImplementationOnce(() => gate.promise)
      .mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    const { client, router } = await openApp(path);
    try {
      await waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
        expect(mine).toHaveBeenCalled();
        expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(0);
      });
      mine.mockImplementation(() => HttpResponse.json({ items: [], next_cursor: null }));
      await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
      expect(client.getQueriesData({ queryKey: ['guild', 'mine'] })[0]?.[1]).toEqual([]);
    } finally {
      gate.resolve(
        HttpResponse.json(
          as({ is_member: true }, { scope: 'GUILD', guild_id: guild.id, title: '失效會籍房間' }),
        ),
      );
    }
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(screen.queryByText('失效會籍房間')).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it.each(['正在輸入', '已經送出'])(
    '從網址開啟公會密碼房，%s時撤權，還沒送出就關閉，已送出就照後端的結果說明',
    async (phase) => {
      serveMember();
      const gate = pendingResponse();
      server.use(publicRooms(() => HttpResponse.json({ items: [], next_cursor: null })));
      const { visit } = serveParty(party(2, { scope: 'GUILD', requires_password: true }), {
        password: '1234',
      });
      visit.mockImplementation(() => gate.promise);
      const verify = vi.fn(() => new HttpResponse(null, { status: 204 }));
      server.use(http.post(base + path + '/password-checks', verify));
      const { client } = await openApp(path);
      await screen.findByRole('dialog', { name: '請輸入房間密碼' });
      socket();
      try {
        if (phase === '正在輸入')
          fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
        else {
          submitPassword();
          await waitFor(() => {
            expect(visit).toHaveBeenCalledOnce();
          });
        }
        emit(
          'subscription.revoked',
          { room: 'guild:01a23ecd-4444-7000-8000-000000000001' },
          'account:1',
        );
        if (phase === '正在輸入')
          await waitFor(() => {
            expect(passwordDialog()).toBeNull();
          });
        else expect(dialog('請輸入房間密碼').getByRole('button', { name: '處理中…' })).toBeTruthy();
      } finally {
        gate.resolve(problem(404, 'PARTY_NOT_FOUND'));
      }
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
        expect(passwordDialog()).toBeNull();
      });
      expect(visit).toHaveBeenCalledTimes(phase === '正在輸入' ? 0 : 1);
      expect(verify).not.toHaveBeenCalled();
      expect(screen.queryAllByText('這間房已關閉或不再公開。')).toHaveLength(
        phase === '正在輸入' ? 0 : 1,
      );
    },
  );

  it.each(['單房撤銷', '仍有權限'])(
    '密碼送出等待身分核對時%s，核對同帳號後只送有效操作',
    async (situation) => {
      const { state } = serveMember();
      const { visit } = serveParty(party(2, { requires_password: true }), { password: '1234' });
      const { client } = await openApp(path);
      await screen.findByRole('dialog', { name: '請輸入房間密碼' });
      socket();
      const gate = pendingResponse();
      const check = vi.fn(async () => (await gate.promise).clone());
      server.use(http.get(base + '/me', check));
      const pending = client.refetchQueries({ queryKey: ['identity', 'me'] });
      try {
        await waitFor(() => {
          expect(check).toHaveBeenCalled();
        });
        submitPassword();
        await waitFor(() => {
          expect(client.isMutating()).toBeGreaterThan(0);
        });
        expect(visit).not.toHaveBeenCalled();
        if (situation === '單房撤銷') {
          emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
          await waitFor(() => {
            expect(passwordDialog()).toBeNull();
          });
        }
      } finally {
        gate.resolve(HttpResponse.json(state.me));
        await act(() => pending);
      }
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      expect(visit).toHaveBeenCalledTimes(situation === '單房撤銷' ? 0 : 1);
    },
  );

  it('漏收離會通知，後端回覆找不到隊伍就清除密碼並留在大廳', async () => {
    serveMember();
    const { visit } = serveParty(party(2, { scope: 'GUILD', requires_password: true }), {
      password: '1234',
    });
    visit.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    const { router } = await openApp(path);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await waitFor(() => {
      expect(passwordDialog()).toBeNull();
    });
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByDisplayValue('1234')).toBeNull();
  });

  it('幹部訂閱撤銷時保留會員的密碼輸入', async () => {
    serveMember();
    server.use(publicRooms(() => HttpResponse.json({ items: [], next_cursor: null })));
    serveParty(party(2, { scope: 'GUILD', requires_password: true }), { password: '1234' });
    await openApp(path);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    socket();
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '12' } });
    emit(
      'subscription.revoked',
      { room: 'guild:01a23ecd-4444-7000-8000-000000000001:officers' },
      'account:1',
    );
    expect(screen.getByDisplayValue('12')).toBeTruthy();
  });

  it('進房期間換帳號，不採用上個帳號的密碼回覆', async () => {
    serveMember();
    const gate = pendingResponse();
    const { visit } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    visit.mockImplementation(() => gate.promise);
    const { client, router } = await openApp(path);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await waitFor(() => {
      expect(visit).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    act(notifySessionChanged);
    await waitFor(() => {
      expect(passwordDialog()).toBeNull();
    });
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByDisplayValue('1234')).toBeNull();
  });

  it('從網址開啟公開密碼房，大廳重讀詳情期間收到公會撤權仍能輸入密碼', async () => {
    serveMember();
    const gate = pendingResponse();
    const { read } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    read.mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    read.mockImplementationOnce(() => gate.promise);
    await openApp(path);
    try {
      await screen.findByText('菇菇練等，歡迎新手');
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(2);
      });
      socket();
      emit(
        'subscription.revoked',
        { room: 'guild:01a23ecd-4444-7000-8000-000000000001' },
        'account:1',
      );
    } finally {
      gate.resolve(problem(403, 'PARTY_PASSWORD_REQUIRED'));
    }
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await shown('隊伍房間');
  });

  it('從網址開啟大廳已列出的公開密碼房，公會撤權後繼續等待原本的進房結果', async () => {
    serveMember();
    const gate = pendingResponse();
    const { visit, state } = serveParty(party(2, { requires_password: true }), {
      password: '1234',
    });
    visit.mockImplementation(() => gate.promise);
    const { router } = await openApp(path);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    await screen.findByText('菇菇練等，歡迎新手');
    socket();
    try {
      submitPassword();
      await waitFor(() => {
        expect(visit).toHaveBeenCalledOnce();
      });
      emit(
        'subscription.revoked',
        { room: 'guild:01a23ecd-4444-7000-8000-000000000001' },
        'account:1',
      );
      expect(passwordDialog()).not.toBeNull();
    } finally {
      state.party = as({ is_visitor: true }, { requires_password: true });
      gate.resolve(new HttpResponse(null, { status: 204 }));
    }
    await shown('隊伍房間');
    expect(router.state.location.pathname).toBe(path);
  });

  it('公開房驗證過期後即使大廳沒有列出，公會撤權也不會清除正在輸入的新密碼', async () => {
    server.use(publicRooms(() => HttpResponse.json({ items: [], next_cursor: null })));
    const { expire } = await openVisited();
    expire();
    const input = await screen.findByLabelText('房間密碼');
    fireEvent.change(input, { target: { value: '1' } });
    emit(
      'subscription.revoked',
      { room: 'guild:01a23ecd-4444-7000-8000-000000000001' },
      'account:1',
    );
    expect(screen.getByDisplayValue('1')).toBe(input);
    submitPassword();
    await shown('隊伍房間');
  });

  /** 看房中的密碼房。expire 模擬隊長更改密碼。 */
  async function openVisited() {
    serveMember();
    const api = serveParty(as({ is_visitor: true }, { requires_password: true }), {
      characters: [hoshino],
      password: '1234',
    });
    const app = await openApp(path);
    await shown('隊伍房間');
    const connection = socket();
    await waitFor(() => {
      expect(connection.partyRooms).toHaveLength(2);
    });
    function expire() {
      const { party: current } = api.state;
      api.state.party = { ...current, viewer: { ...current.viewer, is_visitor: false } };
      emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
    }
    return { ...api, ...app, connection, expire };
  }

  it('不存在或不公開時回到大廳，以通知說明', async () => {
    serveParty(party(2)).read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    const { router } = await openApp(path);
    expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('密碼房沒有驗證時回到大廳要求密碼，輸入後進入房間', async () => {
    serveMember();
    const { visit } = serveParty(party(2, { requires_password: true }), {
      characters: [hoshino],
      password: '1234',
    });
    const { router } = await openApp(path);
    const password = within(await screen.findByRole('dialog', { name: '請輸入房間密碼' }));
    expect(password.queryByRole('alert')).toBeNull();
    expect(router.state.location.pathname).toBe('/');
    expect(visit).not.toHaveBeenCalled();
    submitPassword();
    await shown('隊伍房間');
    expect(router.state.location.pathname).toBe(path);
    expect(visit).toHaveBeenCalledTimes(1);
  });

  it('取消輸入密碼後留在大廳，之後返回大廳也不再要求', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { read, visit } = serveParty(party(2, { requires_password: true }), {
      password: '1234',
    });
    const { router } = await openApp(path);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.click(button('取消'));
    expect(passwordDialog()).toBeNull();
    expect(await screen.findByRole('button', { name: /菇菇練等/ })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(visit).not.toHaveBeenCalled();

    read.mockClear();
    act(() => {
      router.history.push('/nowhere');
    });
    await screen.findByRole('heading', { name: '找不到這個頁面' });
    act(() => {
      router.history.back();
    });
    await screen.findByRole('button', { name: /菇菇練等/ });
    await advance(1000);
    expect(read).not.toHaveBeenCalled();
    expect(passwordDialog()).toBeNull();
  });

  it.each(['限流', '連線失敗'])('公開密碼房撤銷後%s，不顯示舊詳情或重新訂閱', async (cause) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { expire, read, connection } = await openVisited();
    const count = connection.partyRooms.filter((room) => room === 'party:' + id).length;
    read.mockImplementation(() =>
      cause === '限流' ? limited('REQUEST_RATE_LIMITED', 30) : HttpResponse.error(),
    );
    expire();
    await advance(8000);
    expect(screen.queryByText('狐狸拿鐵')).toBeNull();
    expect(screen.queryByRole('button', { name: '離開房間' })).toBeNull();
    expect(connection.partyRooms.filter((room) => room === 'party:' + id)).toHaveLength(count);
    expect(button('回到大廳')).toBeTruthy();
  });

  it('看房期間密碼改變時回到大廳，說明驗證失效並要求重新輸入', async () => {
    const { router, expire } = await openVisited();
    expire();
    const password = within(await screen.findByRole('dialog', { name: '請輸入房間密碼' }));
    expect(password.getByRole('alert').textContent).toBe('驗證已失效，請重新輸入密碼。');
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('heading', { name: '隊伍房間' })).toBeNull();
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1' } });
    expect(password.queryByRole('alert')).toBeNull();
    submitPassword();
    await shown('隊伍房間');
    expect(router.state.location.pathname).toBe(path);
  });

  it('驗證失效後取消，再從大廳進入時只要求密碼', async () => {
    const { expire } = await openVisited();
    expire();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.click(button('取消'));
    await enterFromLobby();
    const password = within(await screen.findByRole('dialog', { name: '請輸入房間密碼' }));
    expect(password.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['被限流', () => limited('REQUEST_RATE_LIMITED', 30), '操作太頻繁，請稍後再試'],
    ['伺服器錯誤', () => problem(503, 'SYSTEM_SHUTTING_DOWN'), '伺服器正在更新，請稍後再試'],
  ])('驗證失效後重讀%s時在大廳說明，不再顯示先前的內容', async (_, failing, message) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { read, state, connection, expire } = await openVisited();
    read.mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    expire();
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
    read.mockImplementation(failing);
    const main = within(await screen.findByRole('main'));
    for (let waited = 0; waited < 10_000 && !main.queryByText(message); waited += 500)
      await advance(500);
    expect(main.getByText(message)).toBeTruthy();
    expect(passwordDialog()).toBeNull();
    expect(screen.queryByText('看房中')).toBeNull();
    const subscribed = connection.partyRooms;

    await advance(30_000);
    expect(connection.partyRooms).toEqual(subscribed);
    read.mockImplementation(() =>
      HttpResponse.json({ ...state.party, viewer: { ...state.party.viewer, is_visitor: true } }),
    );
    await enterFromLobby();
    expect(await screen.findByText('看房中')).toBeTruthy();
  });

  it('回到大廳後重讀房間期間，不能同時進行其他操作', async () => {
    serveMember();
    const { read } = serveParty(party(2, { requires_password: true }), {
      characters: [hoshino],
      password: '1234',
    });
    const gate = pendingResponse();
    read
      .mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'))
      .mockImplementationOnce(() => gate.promise);
    await openApp(path);
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: '快速加入' })).disabled,
    ).toBe(true);
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
    expect(passwordDialog()).toBeNull();
    gate.resolve(problem(403, 'PARTY_PASSWORD_REQUIRED'));
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
  });

  /** 還沒登入，建立訪客後以雨音登入。 */
  function serveGuestSignUp() {
    let signedIn = false;
    server.use(
      http.get(base + '/catalog/job-classes', () =>
        HttpResponse.json({ items: [{ id: 0, name: '初心者' }, ...jobs], next_cursor: null }),
      ),
      http.get(base + '/me', () =>
        signedIn ? HttpResponse.json(guest) : problem(401, 'ACCESS_SESSION_REQUIRED'),
      ),
      http.post(base + '/guest-sessions', () => {
        signedIn = true;
        return HttpResponse.json(created, { status: 201 });
      }),
    );
  }

  async function fillGuest() {
    fireEvent.click(await screen.findByRole('button', { name: /訪客登入/ }));
    fireEvent.change(await screen.findByLabelText('角色名稱'), { target: { value: '雨音' } });
    await within(screen.getByRole('dialog')).findByRole('option', { name: '初心者' });
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('職業'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('等級'), { target: { value: '1' } });
    await waitFor(() => {
      expect(button('建立角色').disabled).toBe(false);
    });
  }

  it('未登入者開啟密碼房時先登入，完成後接著輸入密碼', async () => {
    serveGuestSignUp();
    const { visit } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    const { router } = await openApp(path);
    await fillGuest();
    expect(router.state.location.pathname).toBe('/');
    expect(passwordDialog()).toBeNull();
    fireEvent.click(button('建立角色'));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await shown('隊伍房間');
    expect(router.state.location.pathname).toBe(path);
    expect(visit).toHaveBeenCalledTimes(1);
  });

  it('未登入者開啟密碼房後以 Discord 登入，返回位置是這間房', async () => {
    server.use(
      http.get(base + '/auth/discord/authorize', () =>
        HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize?state=x' }),
      ),
    );
    serveParty(party(2, { requires_password: true }), { password: '1234' });
    await openApp(path);
    const discord = await screen.findByRole('button', { name: '使用 Discord 登入' });
    const assign = vi.fn();
    const { origin } = window.location;
    vi.stubGlobal('location', { origin, pathname: '/', search: '', hash: '', assign });
    fireEvent.click(discord);
    await waitFor(() => {
      expect(assign).toHaveBeenCalledTimes(1);
    });
    expect(sessionStorage.getItem('oneshort.return-to')).toBe(path);
  });

  it('未登入者建立訪客後重讀公開房間，期間留在房間頁', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveGuestSignUp();
    const { read } = serveParty(party(2));
    const { router } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '進入房間' }));
    await fillGuest();
    const gate = pendingResponse();
    read.mockClear();
    read.mockImplementationOnce(() => gate.promise);
    fireEvent.click(button('建立角色'));
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(1);
    });
    await advance(100);
    expect(router.state.location.pathname).toBe(path);
    expect(passwordDialog()).toBeNull();
    gate.resolve(HttpResponse.json(party(2)));
    expect(await screen.findByText('看房中')).toBeTruthy();
  });

  it('看房期間登出時在大廳說明需要密碼，不主動要求登入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { router, expire, read } = await openVisited();
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    expire();
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    await screen.findByRole('button', { name: '登入' });
    expect(await screen.findByText('這間房需要密碼才能進入。')).toBeTruthy();
    read.mockClear();
    await advance(1000);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('登入已過期但還沒收到通知時，回到大廳確認身分後才說明，不主動要求登入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { router, expire } = await openVisited();
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    expire();
    expect(await screen.findByText('這間房需要密碼才能進入。')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    await advance(1000);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('未登入看公開房期間加上密碼時在大廳說明，不主動要求登入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { read } = serveParty(party(2));
    const { router } = await openApp(path);
    await shown('隊伍詳情');
    socket();
    read.mockImplementation(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    emit('parties.changed', { party_id: id, revision: 5 }, 'parties:public');
    expect(await screen.findByText('這間房需要密碼才能進入。')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    await advance(1000);
    expect(screen.queryByRole('dialog')).toBeNull();
    await advance(5000);
    expect(screen.queryByText('這間房需要密碼才能進入。')).toBeNull();
  });

  it('回到大廳後重讀身分期間不開啟視窗，讀完才要求密碼', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    serveParty(party(2, { requires_password: true }), { password: '1234' });
    const { me, finish } = holdIdentity(() => HttpResponse.json(identity.me));
    const { router } = await openApp(path);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    for (let waited = 0; waited < 1000; waited += 50) {
      await advance(50);
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(me).toHaveBeenCalledTimes(2);
    finish();
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
  });

  it.each(['快速加入', '登入'])(
    '未登入時每次開啟都要求登入一次，退回大廳後先按「%s」再取消也一樣',
    async (name) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      serveParty(party(2, { requires_password: true }), { password: '1234' });
      const { finish } = holdIdentity(() => problem(401, 'ACCESS_SESSION_REQUIRED'));
      const { router } = await openApp(path);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/');
      });
      fireEvent.click(await screen.findByRole('button', { name }));
      finish();
      await screen.findByRole('dialog', { name: '快速登入' });
      fireEvent.click(button('取消'));
      await screen.findByRole('dialog', { name: '快速登入' });
      fireEvent.click(button('取消'));
      await advance(1000);
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it('讀取房間期間先按登入，退回大廳後取消，仍要求登入一次', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { read } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    const gate = pendingResponse();
    read.mockImplementationOnce(() => gate.promise);
    const { router } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '登入' }));
    await screen.findByRole('dialog', { name: '快速登入' });
    gate.resolve(problem(403, 'PARTY_PASSWORD_REQUIRED'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    fireEvent.click(button('取消'));
    await screen.findByRole('dialog', { name: '快速登入' });
    fireEvent.click(button('取消'));
    await advance(1000);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('要求密碼前就離開大廳，返回後不再要求', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    const { read } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    const { finish } = holdIdentity(() => HttpResponse.json(identity.me));
    const { router } = await openApp(path);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    act(() => {
      router.history.push('/nowhere');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/nowhere');
    });
    finish();
    await advance(1000);
    read.mockClear();
    act(() => {
      router.history.back();
    });
    await screen.findByRole('button', { name: /菇菇練等/ });
    await advance(1000);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('重讀身分期間已開啟篩選，關閉後才要求密碼', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    serveParty(party(2, { requires_password: true }), { password: '1234' });
    server.use(
      http.get(base + '/catalog/raid-targets', () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
    );
    const { finish } = holdIdentity(() => HttpResponse.json(identity.me));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '篩選' }));
    await screen.findByRole('dialog');
    finish();
    await advance(1000);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(passwordDialog()).toBeNull();
    fireEvent.click(button('關閉'));
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
  });

  it('重讀身分期間已開啟建立房間，關閉後才要求密碼', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    serveParty(party(2, { requires_password: true }), { password: '1234' });
    server.use(
      http.get(base + '/catalog/raid-targets', () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
    );
    const { finish } = holdIdentity(() => HttpResponse.json(identity.me));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '建立房間' }));
    finish();
    expect(await screen.findByRole('dialog', { name: '建立房間' })).toBeTruthy();
    await advance(1000);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(dialog('建立房間').getByRole('button', { name: '取消' }));
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
  });

  it('重讀身分期間已開啟手機預覽，返回後才要求密碼', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setWidth(390);
    const { state: identity } = serveMember();
    serveParty(party(2, { requires_password: true }), { password: '1234' });
    const { finish } = holdIdentity(() => HttpResponse.json(identity.me));
    const { router } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: /菇菇練等/ }));
    await screen.findByRole('button', { name: '進入房間' });
    finish();
    await advance(1000);
    expect(passwordDialog()).toBeNull();
    act(() => {
      router.history.back();
    });
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('button', { name: '進入房間' })).toBeNull();
  });

  it('重讀身分期間已按快速加入，說明結果後才要求密碼', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    serveParty(party(2, { requires_password: true }), { password: '1234' });
    const quick = pendingResponse();
    const { finish } = holdIdentity(() => HttpResponse.json(identity.me));
    const join = vi.fn(() => quick.promise);
    server.use(http.post(base + '/parties/quick-join', () => join()));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    finish();
    await waitFor(() => {
      expect(join).toHaveBeenCalledTimes(1);
    });
    quick.resolve(problem(409, 'PARTY_NO_COMPATIBLE_SLOT'));
    expect(await screen.findByText('目前沒有符合條件的開放房')).toBeTruthy();
    await advance(1000);
    expect(screen.getByText('目前沒有符合條件的開放房')).toBeTruthy();
    expect(passwordDialog()).toBeNull();
    await advance(5000);
    expect(await screen.findByRole('dialog', { name: '請輸入房間密碼' })).toBeTruthy();
  });

  it('驗證失效後房間關閉時在大廳說明原因', async () => {
    const { router, read, expire } = await openVisited();
    read
      .mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'))
      .mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    expire();
    expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(passwordDialog()).toBeNull();
  });

  it('回應裡的房間密碼不留在查詢快取', async () => {
    serveMember();
    serveParty(
      as(
        { is_member: true, is_manager: true },
        { requires_password: true, password: 'maple-1234' },
        [slot(5, mine(hoshino, { role: 'LEADER' }))],
      ),
    );
    const { client } = await openApp(path);
    await shown('隊伍房間');
    const kept = client.getQueryCache().getAll();
    expect(JSON.stringify(kept.map(({ state }) => state))).toContain('菇菇練等，歡迎新手');
    expect(JSON.stringify(kept.map(({ state }) => state))).not.toContain('maple-1234');
  });

  it('超過快取期限仍保留同房倒數，期限到才自動補讀', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { read } = serveParty(party(2));
    const unavailable = problem(503, 'SYSTEM_SHUTTING_DOWN');
    unavailable.headers.set('Retry-After', '600');
    read.mockImplementationOnce(() => unavailable);
    const { router, client } = await openApp(path);
    await screen.findByRole('button', { name: /600 秒後可重試/ });
    fireEvent.click(button('回到大廳'));
    await screen.findByRole('heading', { name: '所有房間' });
    await advance(360000);
    expect(client.getQueryCache().findAll({ queryKey: ['party', 'detail', id] })).toHaveLength(0);
    await act(() => router.navigate({ to: '/parties/$partyId', params: { partyId: id } }));
    const retry = await screen.findByRole<HTMLButtonElement>('button', {
      name: /2(40|39) 秒後可重試/,
    });
    expect(retry.disabled).toBe(true);
    expect(read).toHaveBeenCalledOnce();
    await advance(241000);
    await shown('隊伍詳情');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('限流時倒數，期滿自動補讀一次，再被擋才由使用者重試', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { read } = serveParty(party(2));
    read
      .mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30))
      .mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openApp(path);
    expect((await screen.findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    expect(button('30 秒後可重試').disabled).toBe(true);
    await advance(31_000);
    expect(read).toHaveBeenCalledTimes(2);
    expect(button(/(30|29) 秒後可重試/).disabled).toBe(true);
    await advance(60_000);
    expect(read).toHaveBeenCalledTimes(2);
    fireEvent.click(button('重新載入'));
    await shown('隊伍詳情');
  });

  it('更新失敗時保留原本的內容並提示', async () => {
    const { read } = serveParty(party(2));
    await openApp(path);
    await shown('隊伍詳情');
    read.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    socket();
    emit('parties.changed', { party_id: id, revision: 5 }, 'parties:public');
    expect((await screen.findByRole('alert')).textContent).toContain('無法取得最新內容。');
    expect(screen.getByText('狐狸拿鐵')).toBeTruthy();
  });

  it('已關閉的隊伍只能查看', async () => {
    serveMember();
    serveParty(as({}, { status: 'CLOSED' }, [slot(5, mine(hoshino)), slot(6)]));
    await openApp(path);
    await screen.findByRole('heading', { name: '隊伍已關閉' });
    await screen.findByText('（你的角色）');
    for (const name of [/加入/, '進入房間', '離開隊伍', '離開房間'])
      expect(screen.queryByRole('button', { name })).toBeNull();
  });
});

describe('即時更新', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  it('只有看房或在隊時訂閱這間房，離隊後恢復看房要重新訂閱', async () => {
    serveMember();
    serveParty(party(2, {}, [slot(5), slot(6)]), { characters: [hoshino] });
    await openApp(path);
    await shown('隊伍詳情');
    const connection = socket();
    expect(connection.partyRooms).toEqual(['parties:public']);
    fireEvent.click(button('進入房間'));
    await shown('隊伍房間');
    await waitFor(() => {
      expect(connection.partyRooms).toEqual(['parties:public', 'party:' + id]);
    });
    emit('subscription.revoked', { rooms: ['party:' + id] }, 'account:1');
    await waitFor(() => {
      expect(connection.partyRooms).toEqual(['parties:public', 'party:' + id, 'party:' + id]);
    });
    expect(connection.partyRooms.at(-1)).toBe('party:' + id);
  });

  it('待審核時不訂閱這間房，收到處理結果的通知後更新', async () => {
    serveMember();
    const { state } = serveParty(
      as({ has_pending_application: true }, { requires_approval: true }),
    );
    await openApp(path);
    expect(await screen.findByText('待審核')).toBeTruthy();
    const connection = socket();
    expect(connection.partyRooms).toEqual(['parties:public']);
    state.party = as({ is_member: true }, {}, [slot(5, mine(hoshino)), slot(6)]);
    emit(
      'notification.created',
      {
        notification_id: 'n',
        type: 'PARTY_APPLICATION_REVIEWED',
        data: { party_id: id },
        actor: null,
        created_at: '2026-12-24T12:00:00Z',
      },
      'account:1',
    );
    expect(await screen.findByText('已入隊')).toBeTruthy();
  });

  it('只在版本較新時重讀，其他房間的事件不重讀', async () => {
    serveMember();
    const { read } = serveParty(as({ is_visitor: true }));
    await openApp(path);
    await shown('隊伍房間');
    socket();
    await advance(100);
    const before = read.mock.calls.length;
    emit('party.updated', { party_id: id, revision: 1 });
    emit('party.updated', { party_id: 'other', revision: 9 }, 'party:other');
    await advance(100);
    expect(read).toHaveBeenCalledTimes(before);
    emit('party.updated', { party_id: id, revision: 2 });
    await advance(100);
    expect(read).toHaveBeenCalledTimes(before + 1);
  });

  it('收到換人通知後才到的待審申請，不存到前一個帳號', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    const { state } = serveParty(
      as({ has_pending_application: true }, { requires_approval: true }),
    );
    const pending = (slot: number) => ({
      id: slotId(slot),
      party_id: id,
      character_id: hoshino.id,
      preferred_slot_id: slotId(slot),
      status: 'PENDING' as const,
    });
    state.applications = [pending(5)];
    const { client } = await openApp(path);
    await shown('隊伍房間');
    const key = ['party', 'applications', id, identity.me.account.id];
    await waitFor(() => {
      expect(client.getQueryData(key)).toEqual([pending(5)]);
    });
    const gate = pendingResponse();
    const reread = vi.fn(() => gate.promise);
    server.use(http.get(base + '/me/applications', reread));
    void client.invalidateQueries({ queryKey: key });
    await waitFor(() => {
      expect(reread).toHaveBeenCalledTimes(1);
    });
    act(() => {
      notifySessionChanged();
    });
    gate.resolve(HttpResponse.json({ items: [pending(6)], next_cursor: null }));
    await advance(50);
    expect(client.getQueryData(key)).toEqual([pending(5)]);
    await advance(1000);
  });

  describe('沒收到換人通知，重讀身分時才發現已換人', () => {
    const next = {
      ...guest,
      account: { ...guest.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b1' },
    };
    const pending = (slot: number) => ({
      id: slotId(slot),
      party_id: id,
      character_id: hoshino.id,
      preferred_slot_id: slotId(slot),
      status: 'PENDING' as const,
    });

    /** 前一個帳號已讀過房間與待審申請，之後的身分重讀由 me 控制。 */
    async function setup() {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { state: identity } = serveMember();
      const { read, state } = serveParty(
        as({ has_pending_application: true }, { requires_approval: true }),
      );
      state.applications = [pending(6)];
      const view = await openApp(path);
      await shown('隊伍房間');
      const account = identity.me.account.id;
      const keys = {
        detail: ['party', 'detail', id, account],
        applications: ['party', 'applications', id, account],
      };
      await waitFor(() => {
        expect(view.client.getQueryData(keys.applications)).toEqual([pending(6)]);
      });
      const me = pendingResponse();
      const readMe = vi.fn(async () => (await me.promise).clone());
      server.use(http.get(base + '/me', readMe));
      return { ...view, read, keys, me, readMe, identity };
    }

    it.each([
      ['200', () => HttpResponse.json(party(2, { title: '別人看到的房間' }))],
      ['403', () => problem(403, 'PARTY_PASSWORD_REQUIRED')],
      ['404', () => problem(404, 'PARTY_NOT_FOUND')],
    ])('房間的 %s 先到時不採用，確認換人後清除原帳號的申請資格', async (_, response) => {
      const { client, router, read, keys, me, readMe } = await setup();
      const initial = client.getQueryData(keys.detail);
      const gate = pendingResponse();
      read.mockClear();
      read.mockImplementation(() => gate.promise);
      void client.invalidateQueries({ queryKey: keys.detail });
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(1);
      });
      void client.refetchQueries({ queryKey: ['identity', 'me'] });
      await waitFor(() => {
        expect(readMe).toHaveBeenCalledTimes(1);
      });
      gate.resolve(response());
      await advance(100);
      expect(client.getQueryData(keys.detail)).toEqual(initial);
      expect(router.state.location.pathname).toBe(path);
      read.mockImplementation(() => pendingResponse().promise);
      me.resolve(HttpResponse.json(next));
      await advance(100);
      expect(client.getQueryData(['identity', 'me'])).toEqual(next);
      expect(client.getQueryData(keys.detail)).toBeUndefined();
      expect(client.getQueryData(keys.applications)).toBeUndefined();
      expect(router.state.location.pathname).toBe(path);
      expect(screen.queryByText('別人看到的房間')).toBeNull();
    });

    it('待審申請先到時不採用，確認換人後清除原帳號的申請', async () => {
      const { client, keys, me, readMe } = await setup();
      const gate = pendingResponse();
      const reread = vi.fn(() => gate.promise);
      server.use(http.get(base + '/me/applications', reread));
      void client.invalidateQueries({ queryKey: keys.applications });
      await waitFor(() => {
        expect(reread).toHaveBeenCalledTimes(1);
      });
      void client.refetchQueries({ queryKey: ['identity', 'me'] });
      await waitFor(() => {
        expect(readMe).toHaveBeenCalledTimes(1);
      });
      gate.resolve(HttpResponse.json({ items: [], next_cursor: null }));
      await advance(100);
      expect(client.getQueryData(keys.applications)).toEqual([pending(6)]);
      me.resolve(HttpResponse.json(next));
      await advance(100);
      expect(client.getQueryData(['identity', 'me'])).toEqual(next);
      expect(client.getQueryData(keys.applications)).toBeUndefined();
      expect(client.getQueryData(keys.detail)).toBeUndefined();
    });

    /** 房間與待審申請都已送出重讀，回應由 finish 控制。 */
    async function rereading() {
      const view = await setup();
      const { client, read, keys } = view;
      const initial = client.getQueryData(keys.detail);
      const detail = pendingResponse();
      const applications = pendingResponse();
      const readApplications = vi.fn(async () => (await applications.promise).clone());
      read.mockClear();
      read.mockImplementation(() => detail.promise);
      server.use(http.get(base + '/me/applications', readApplications));
      void client.invalidateQueries({ queryKey: keys.detail });
      void client.invalidateQueries({ queryKey: keys.applications });
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(1);
        expect(readApplications).toHaveBeenCalledTimes(1);
      });
      return {
        ...view,
        finish: () => {
          detail.resolve(
            HttpResponse.json(
              as(
                { has_pending_application: true },
                { requires_approval: true, title: '重讀後的房間' },
              ),
            ),
          );
          applications.resolve(HttpResponse.json({ items: [pending(5)], next_cursor: null }));
        },
        expectUnchanged: () => {
          expect(client.getQueryData(keys.detail)).toEqual(initial);
          expect(client.getQueryData(keys.applications)).toEqual([pending(6)]);
        },
        expectCleared: () => {
          expect(client.getQueryData(['identity', 'me'])).toEqual(next);
          expect(client.getQueryData(keys.detail)).toBeUndefined();
          expect(client.getQueryData(keys.applications)).toBeUndefined();
          expect(screen.queryByText('重讀後的房間')).toBeNull();
        },
        expectUpdated: () => {
          expect(client.getQueryData(keys.detail)).toMatchObject({ title: '重讀後的房間' });
          expect(client.getQueryData(keys.applications)).toEqual([pending(5)]);
        },
      };
    }

    it.each(['同一帳號', '別的帳號'])(
      '等待期間身分又重讀一次時，等最後一次結果，若是%s則依結果處理',
      async (kind) => {
        const { client, readMe, identity, finish, expectUnchanged, expectUpdated, expectCleared } =
          await rereading();
        const again = pendingResponse();
        void client.refetchQueries({ queryKey: ['identity', 'me'] });
        await waitFor(() => {
          expect(readMe).toHaveBeenCalledTimes(1);
        });
        finish();
        await advance(100);
        readMe.mockImplementation(() => again.promise);
        void client.invalidateQueries({ queryKey: ['identity', 'me'] });
        await waitFor(() => {
          expect(readMe).toHaveBeenCalledTimes(2);
        });
        await advance(100);
        expectUnchanged();
        again.resolve(HttpResponse.json(kind === '同一帳號' ? identity.me : next));
        await advance(100);
        if (kind === '同一帳號') expectUpdated();
        else expectCleared();
      },
    );

    it.each(['同一帳號', '別的帳號'])(
      '身分重試因切到背景而暫停時，等恢復後的結果，若是%s則依結果處理',
      async (kind) => {
        const {
          client,
          me,
          readMe,
          identity,
          finish,
          expectUnchanged,
          expectUpdated,
          expectCleared,
        } = await rereading();
        readMe.mockImplementationOnce(() => Promise.resolve(problem(503, 'SYSTEM_SHUTTING_DOWN')));
        void client.refetchQueries({ queryKey: ['identity', 'me'] });
        await waitFor(() => {
          expect(readMe).toHaveBeenCalledTimes(1);
        });
        try {
          act(() => {
            focusManager.setFocused(false);
          });
          await advance(2000);
          expect(client.getQueryState(['identity', 'me'])?.fetchStatus).toBe('paused');
          expect(screen.queryByRole('heading', { name: '隊伍房間' })).toBeNull();
          finish();
          await advance(100);
          expectUnchanged();
          me.resolve(HttpResponse.json(kind === '同一帳號' ? identity.me : next));
          act(() => {
            focusManager.setFocused(true);
          });
          await advance(100);
          if (kind === '同一帳號') expectUpdated();
          else expectCleared();
        } finally {
          focusManager.setFocused(undefined);
        }
      },
    );

    it.each(['同一帳號', '別的帳號'])('回到前景時先確認身分，若是%s則依結果處理', async (kind) => {
      const { client, read, keys, me, identity } = await setup();
      const initial = client.getQueryData(keys.detail);
      read.mockImplementation(() =>
        HttpResponse.json(
          as({ has_pending_application: true }, { requires_approval: true, title: '重讀後的房間' }),
        ),
      );
      await advance(6000);
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });
      try {
        await advance(100);
        expect(client.getQueryData(keys.detail)).toEqual(initial);
        me.resolve(HttpResponse.json(kind === '同一帳號' ? identity.me : next));
        await advance(100);
        if (kind === '同一帳號')
          expect(client.getQueryData(keys.detail)).toMatchObject({ title: '重讀後的房間' });
        else {
          expect(client.getQueryData(keys.detail)).toBeUndefined();
          expect(client.getQueryData(keys.applications)).toBeUndefined();
        }
      } finally {
        focusManager.setFocused(undefined);
      }
    });
  });

  it('離開房間的結果在重新登入後才到時，留在房間', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state } = serveMember();
    const { exit } = serveParty(as({ is_visitor: true }));
    const { router } = await openApp(path);
    const gate = pendingResponse();
    exit.mockImplementationOnce(() => gate.promise);
    fireEvent.click(await screen.findByRole('button', { name: '離開房間' }));
    await waitFor(() => {
      expect(exit).toHaveBeenCalledTimes(1);
    });
    state.signedIn = false;
    act(() => {
      notifySessionChanged();
    });
    await screen.findByRole('button', { name: '登入' });
    state.signedIn = true;
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '登入' })).toBeNull();
    });
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await advance(1000);
    expect(router.state.location.pathname).toBe(path);
    expect(button('離開房間').disabled).toBe(false);
  });

  it('離隊視窗開著時換成另一個在隊的帳號，關閉視窗且不送出離隊', async () => {
    const { state } = serveMember({ items: [hoshino] });
    const { leave } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    const { client } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    await screen.findByRole('dialog', { name: '離開隊伍' });
    // 新帳號的詳情已讀過，換人時不經過載入畫面。
    const other = '01a23ecd-d6b0-7a12-8256-2496582960b1';
    client.setQueryData(
      ['party', 'detail', id, other],
      client.getQueryData(['party', 'detail', id, state.me.account.id]),
    );
    state.me = { ...state.me, account: { ...state.me.account, id: other } };
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '離開隊伍' })).toBeNull();
    });
    expect(await screen.findByRole('button', { name: '離開隊伍' })).toBeTruthy();
    expect(leave).not.toHaveBeenCalled();
  });

  it('換成別的帳號時不沿用前一個人的資格', async () => {
    serveMember();
    const { read } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    await openApp(path);
    await shown('隊伍房間');
    const gate = pendingResponse();
    read.mockImplementation(() => gate.promise);
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    server.use(
      http.get(base + '/me', () =>
        HttpResponse.json({
          ...guest,
          account: { ...guest.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b1' },
        }),
      ),
    );
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(screen.queryByText('已入隊')).toBeNull();
    });
    gate.resolve(HttpResponse.json(party(2)));
    await shown('隊伍詳情');
  });
});

describe('身分未知時讀到的房間', () => {
  it.each([429, 503])('收到 %i 後身分核對用掉二十秒，只等剩餘十秒', async (status) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    const { read } = serveParty(party(2));
    const { client } = await openApp(path);
    await shown('隊伍詳情');
    const result = pendingResponse();
    const check = pendingResponse();
    const me = vi.fn(() => check.promise);
    read.mockClear();
    read.mockImplementationOnce(() => result.promise);
    server.use(http.get(base + '/me', me));
    void client.invalidateQueries({ queryKey: ['party', 'detail', id] });
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    void client.refetchQueries({ queryKey: ['identity', 'me'] });
    await waitFor(() => {
      expect(me).toHaveBeenCalled();
    });
    const delayed = status === 429 ? limited() : problem(503, 'SYSTEM_SHUTTING_DOWN');
    delayed.headers.set('Retry-After', '30');
    result.resolve(delayed);
    await advance(200);
    await advance(20_000);
    check.resolve(HttpResponse.json(identity.me));
    await advance(100);
    expect(screen.getByRole('button', { name: /10 秒後可重試/ })).toBeTruthy();
    expect(read).toHaveBeenCalledOnce();
    await advance(10_000);
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
  });

  it.each(['管理身分', '密碼保護', '一般公開'])(
    '重驗身分失敗，%s只允許純公開內容',
    async (kind) => {
      serveMember();
      const { read } = serveParty(as({ is_manager: true }, { note: '上一位管理者' }));
      const { client } = await openApp(path);
      await screen.findByText('上一位管理者');
      server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
      read.mockImplementation(() =>
        HttpResponse.json(
          as(
            { is_manager: kind === '管理身分' },
            { requires_password: kind === '密碼保護', note: '後續讀取的內容' },
          ),
        ),
      );
      act(notifySessionChanged);
      await waitFor(() => {
        expect(client.getQueryState(['identity', 'me'])?.status).toBe('error');
      });
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      expect(screen.queryByText('上一位管理者')).toBeNull();
      expect(screen.queryByRole('button', { name: '關閉房間' })).toBeNull();
      if (kind === '一般公開') expect(await screen.findByText('後續讀取的內容')).toBeTruthy();
      else expect(screen.queryByText('後續讀取的內容')).toBeNull();
    },
  );

  it('登出後不沿用身分未知時讀到的內容', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    let me = () => problem(400, 'REQUEST_VALIDATION_FAILED');
    server.use(http.get(base + '/me', () => me()));
    const { read } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    const { client } = await openApp(path);
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByText('已入隊')).toBeNull();

    me = () => HttpResponse.json(identity.me);
    act(() => {
      notifySessionChanged();
    });
    expect(await screen.findByText('（你的角色）')).toBeTruthy();
    await advance(10_000);

    const gate = pendingResponse();
    read.mockClear();
    read.mockImplementation(() => gate.promise);
    me = () => problem(401, 'ACCESS_SESSION_REQUIRED');
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    await advance(100);
    expect(screen.queryByText('已入隊')).toBeNull();
    gate.resolve(HttpResponse.json(party(2)));
    await shown('隊伍詳情');
  });
});

describe('頁面操作', () => {
  it('入席與離隊後按下的按鈕消失，焦點移到標題', async () => {
    serveMember();
    serveParty(as({ is_visitor: true }), { characters: [hoshino] });
    await openApp(path);
    const join = await screen.findByRole('button', { name: '加入隊伍，第 5 席' });
    act(() => {
      join.focus();
    });
    fireEvent.click(join);
    await screen.findByText('已入隊');
    expect(document.activeElement?.textContent).toBe('隊伍房間');
    act(() => {
      button('離開隊伍').focus();
    });
    fireEvent.click(button('離開隊伍'));
    fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
    // 離隊後先收起房間，重新顯示時焦點才回到標題。
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement?.textContent).toBe('隊伍房間');
    });
  });

  it('開啟後焦點在標題', async () => {
    serveParty(party(2));
    await openApp(path);
    await shown('隊伍詳情');
    expect(document.activeElement?.textContent).toBe('隊伍詳情');
  });

  it('主要導覽的房間回到大廳，手機在聊天時先回到房間頁', async () => {
    setWidth(390);
    serveParty(party(2));
    const { router } = await openApp(path);
    await shown('隊伍詳情');
    fireEvent.click(button('聊天'));
    fireEvent.click(button('房間'));
    expect(router.state.location.pathname).toBe(path);
    fireEvent.click(button('房間'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('進行中而沒有開放的席位時顯示暫無空位，保留加入方式', async () => {
    serveParty(party(2, { status: 'ACTIVE' }, [slot(5, { is_open: false })]));
    await openApp(path);
    await shown('隊伍詳情');
    expect(screen.getByText('暫無空位')).toBeTruthy();
    expect(screen.getByText('開放')).toBeTruthy();
    expect(screen.queryByText('已滿')).toBeNull();
  });

  it('全部席位有人時只顯示已滿', async () => {
    serveParty(
      party(2, { status: 'ACTIVE' }, [
        slot(5, { member: seated(null, { placeholder_label: '朋友' }) }),
      ]),
    );
    await openApp(path);
    await shown('隊伍詳情');
    expect(screen.getByText('已滿')).toBeTruthy();
    for (const text of ['暫無空位', '招募中', '開放']) expect(screen.queryByText(text)).toBeNull();
  });

  it('隱藏的房間對隊員顯示閒置', async () => {
    serveMember();
    serveParty(as({ is_member: true }, { status: 'HIDDEN' }, [slot(5, mine(hoshino))]));
    await openApp(path);
    await shown('隊伍房間');
    expect(screen.getByText('閒置')).toBeTruthy();
    expect(screen.queryByText('已入隊')).toBeNull();
  });

  it('後端新增前端還不認得的房間狀態時顯示原值', async () => {
    serveParty(party(2, { status: 'PAUSED' as Party['status'] }));
    await openApp(path);
    expect(await screen.findByText('PAUSED')).toBeTruthy();
  });
});
