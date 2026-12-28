import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  base,
  created,
  guest,
  limited,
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
import { server } from '../../mocks/server';
import { notifySessionChanged } from '../../shared/api';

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

  it('公會隊伍不提供進入房間', async () => {
    serveMember();
    serveParty(party(2, { scope: 'GUILD' }));
    await openApp(path);
    await shown('隊伍詳情');
    expect(screen.queryByRole('button', { name: '進入房間' })).toBeNull();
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

  it('離隊失敗時在視窗說明原因，送出期間不能重複按', async () => {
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
    expect((await dialog('離開隊伍').findByRole('alert')).textContent).toBe(
      '這個角色已經不在隊伍中。',
    );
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
    confirmClose();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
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

  it('關閉被拒絕後讀不到房間的現況時留在視窗，可以再試一次', async () => {
    const { close, read, router } = await openAsLeader();
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
      return problem(404, 'PARTY_NOT_FOUND');
    });
    confirmClose();
    await dialog('關閉房間').findByRole('alert');
    expect(router.state.location.pathname).toBe(path);
    fireEvent.click(dialog('關閉房間').getByRole('button', { name: '關閉房間' }));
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
    await dialog('關閉房間').findByRole('button', { name: '處理中…' });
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

  it('讀取失敗時可以重試，限流時倒數', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { read } = serveParty(party(2));
    read.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openApp(path);
    expect((await screen.findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    expect(button('30 秒後可重試').disabled).toBe(true);
    await advance(30_000);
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
      expect(connection.partyRooms).toHaveLength(3);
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
      const readMe = vi.fn(() => me.promise);
      server.use(http.get(base + '/me', readMe));
      return { ...view, read, keys, me, readMe, identity };
    }

    it.each([
      ['200', () => HttpResponse.json(party(2, { title: '別人看到的房間' }))],
      ['403', () => problem(403, 'PARTY_PASSWORD_REQUIRED')],
      ['404', () => problem(404, 'PARTY_NOT_FOUND')],
    ])('房間的 %s 先到時，不影響原本的帳號', async (_, response) => {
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
      expect(client.getQueryData(keys.detail)).toEqual(initial);
    });

    it('待審申請先到時，不影響原本的帳號', async () => {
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
      me.resolve(HttpResponse.json(next));
      await advance(100);
      expect(client.getQueryData(['identity', 'me'])).toEqual(next);
      expect(client.getQueryData(keys.applications)).toEqual([pending(6)]);
    });

    /** 房間與待審申請都已送出重讀，回應由 finish 控制。 */
    async function rereading() {
      const view = await setup();
      const { client, read, keys } = view;
      const initial = client.getQueryData(keys.detail);
      const detail = pendingResponse();
      const applications = pendingResponse();
      const readApplications = vi.fn(() => applications.promise);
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
        expectUpdated: () => {
          expect(client.getQueryData(keys.detail)).toMatchObject({ title: '重讀後的房間' });
          expect(client.getQueryData(keys.applications)).toEqual([pending(5)]);
        },
      };
    }

    it.each(['同一帳號', '別的帳號'])(
      '等待期間身分又重讀一次時，等最後一次結果，若是%s則依結果處理',
      async (kind) => {
        const { client, readMe, identity, finish, expectUnchanged, expectUpdated } =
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
        else expectUnchanged();
      },
    );

    it.each(['同一帳號', '別的帳號'])(
      '身分重試因切到背景而暫停時，等恢復後的結果，若是%s則依結果處理',
      async (kind) => {
        const { client, me, readMe, identity, finish, expectUnchanged, expectUpdated } =
          await rereading();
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
          finish();
          await advance(100);
          expectUnchanged();
          me.resolve(HttpResponse.json(kind === '同一帳號' ? identity.me : next));
          act(() => {
            focusManager.setFocused(true);
          });
          await advance(100);
          if (kind === '同一帳號') expectUpdated();
          else expectUnchanged();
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
        else expect(client.getQueryData(keys.detail)).toEqual(initial);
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
  it('登出後不沿用身分未知時讀到的內容', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state: identity } = serveMember();
    let me = () => problem(400, 'REQUEST_VALIDATION_FAILED');
    server.use(http.get(base + '/me', () => me()));
    const { read } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    await openApp(path);
    expect(await screen.findByText('已入隊')).toBeTruthy();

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
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement?.textContent).toBe('隊伍房間');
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
