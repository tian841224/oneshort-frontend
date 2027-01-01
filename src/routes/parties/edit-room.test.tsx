import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import {
  base,
  limited,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../../features/identity/fixtures';
import {
  application,
  maps,
  party,
  raidTargets,
  seated,
  serveParty,
  slot,
  slotId,
} from '../../features/party/fixtures';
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
import { server } from '../../mocks/server';

type Raid = (typeof raidTargets)[number];

const { hoshino, aoi, amane } = roles;
const berry = { ...amane, id: 'berry', name: '小莓果', job_class_id: 232, level: 145 };
const peach = { ...berry, id: 'peach', name: '白桃氣泡' };
const mori = { ...amane, id: 'mori', name: '森野', level: 152 };
const [zakum, papulatus] = raidTargets as [Raid, Raid];

const bishop = slot(5, { job_class_ids: [232], min_level: 120, note: '需要祈禱技能' });
const shut = slot(6, { job_class_ids: [112, 312], min_level: 130, is_open: false });

setUpPartyPage();
beforeEach(() => {
  serveMember({ items: [hoshino] });
  server.use(
    http.get(base + '/catalog/raid-targets', () =>
      HttpResponse.json({ items: raidTargets, next_cursor: null }),
    ),
    http.get(base + '/catalog/maps', () => HttpResponse.json({ items: maps, next_cursor: null })),
  );
});

/** 本人（星野凜）是隊長，第 2 到 4 席有人。 */
function hosted(vacancies: Party['slots'] = [bishop, shut], overrides: Partial<Party> = {}) {
  return {
    ...as(
      { is_member: true, is_manager: true },
      {
        type: 'BOSS',
        title: '炎魔兩場',
        target: { ...party(2).target, name: '殘暴炎魔', map_id: null, raid_target_id: zakum.id },
        ...overrides,
      },
    ),
    slots: [
      slot(1, mine(hoshino, { role: 'LEADER' })),
      ...[2, 3, 4].map((order) =>
        slot(order, mine({ ...mori, id: 'm' + String(order), name: '隊員' + String(order) })),
      ),
      ...vacancies,
    ],
  };
}

/** 其他玩家坐進指定的席位，不經過這個分頁。 */
function join(state: ReturnType<typeof serveParty>['state'], order: number, character = berry) {
  state.party = {
    ...state.party,
    revision: state.party.revision + 1,
    slots: state.party.slots.map((item) =>
      item.slot_order === order ? { ...item, member: seated(character), is_open: true } : item,
    ),
  };
}

function press(name: string | RegExp, scope = within(document.body)) {
  fireEvent.click(scope.getByRole('button', { name }));
}

function fill(label: string, value: string, scope = within(screen.getByRole('dialog'))) {
  fireEvent.change(scope.getByLabelText(label), { target: { value } });
}

function value(label: string) {
  return within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(label).value;
}

function save() {
  press('儲存', within(screen.getByRole('dialog')));
}

async function closed() {
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
}

async function openRoom(url = path) {
  const app = await openApp(url);
  await shown('隊伍房間');
  return app;
}

describe('招募開關', () => {
  it('房主點整列就能關閉招募並隱藏條件，再點一次恢復，每次只更新該席', async () => {
    const { editSlot } = serveParty(hosted());
    await openRoom();
    expect(seats().slice(4)).toEqual(['05開放主教 Lv.120+需要祈禱技能調整條件', '關閉調整條件']);
    press('第 5 席開放中，按下後關閉招募');
    await waitFor(() => {
      expect(seats()[4]).toBe('關閉調整條件');
    });
    press('第 5 席已關閉，按下後開放招募');
    await waitFor(() => {
      expect(seats()[4]).toBe('05開放主教 Lv.120+需要祈禱技能調整條件');
    });
    expect(editSlot.mock.calls).toEqual([
      [slotId(5), { is_open: false }, expect.stringMatching(KEY)],
      [slotId(5), { is_open: true }, expect.stringMatching(KEY)],
    ]);
    expect(editSlot.mock.calls[0]?.[2]).not.toBe(editSlot.mock.calls[1]?.[2]);
  });

  it('送出期間連點只送出一次，焦點留在該列', async () => {
    const { editSlot } = serveParty(hosted());
    const gate = pendingResponse();
    editSlot.mockImplementationOnce(() => gate.promise);
    await openRoom();
    const row = button('第 5 席開放中，按下後關閉招募');
    row.focus();
    fireEvent.click(row);
    fireEvent.click(row);
    press('第 6 席已關閉，按下後開放招募');
    await waitFor(() => {
      expect(editSlot).toHaveBeenCalledTimes(1);
    });
    expect(document.activeElement).toBe(row);
    expect(button('調整條件，第 5 席').disabled).toBe(true);
    gate.resolve(HttpResponse.json(bishop));
    await waitFor(() => {
      expect(button('調整條件，第 5 席').disabled).toBe(false);
    });
    expect(editSlot).toHaveBeenCalledTimes(1);
  });

  it('切換前剛有人加入時說明原因並更新名單', async () => {
    const { editSlot, state } = serveParty(hosted());
    editSlot.mockImplementationOnce(() => {
      join(state, 5);
      return problem(409, 'PARTY_SLOT_OCCUPIED');
    });
    await openRoom();
    press('第 5 席開放中，按下後關閉招募');
    expect((await screen.findByRole('alert')).textContent).toBe('這個空位剛有人加入，請重新選擇。');
    await waitFor(() => {
      expect(seats()[4]).toContain('小莓果');
    });
  });

  it('不是房主時只看到未開放，沒有開關與編輯按鈕', async () => {
    serveParty({ ...hosted(), viewer: as({ is_visitor: true }).viewer });
    await openRoom();
    expect(seats()[5]).toBe('06未開放');
    expect(screen.queryByRole('button', { name: /招募|調整|編輯/ })).toBeNull();
  });

  it('公會幹部不能切換招募，仍可調整條件，不送出開關', async () => {
    serveMember({ items: [aoi], current: aoi });
    const { editSlot } = serveParty(hosted(undefined, { scope: 'GUILD' }));
    await openRoom();
    await screen.findByRole('button', { name: '調整條件，第 6 席' });
    expect(seats()[5]).toBe('06未開放調整條件');
    expect(screen.queryByRole('button', { name: /招募/ })).toBeNull();
    press('調整條件，第 6 席');
    await screen.findByRole('dialog', { name: '調整第 6 席' });
    fill('最低等級', '150');
    save();
    await closed();
    expect(editSlot.mock.calls[0]?.[1]).toEqual({
      job_class_ids: [112, 312],
      min_level: 150,
      max_level: null,
      note: '',
    });
  });

  it('已關閉的房間不能再修改', async () => {
    serveParty(hosted(undefined, { status: 'CLOSED' }));
    await openApp(path);
    await shown('隊伍已關閉');
    expect(screen.queryByRole('button', { name: /招募|調整|編輯/ })).toBeNull();
  });
});

describe('調整條件', () => {
  async function openSeat(order: number) {
    press(`調整條件，第 ${String(order)} 席`);
    await screen.findByRole('dialog', { name: `調整第 ${String(order)} 席` });
  }

  it('帶入目前的條件，關閉中的席位改完仍關閉，重新開放才顯示新條件', async () => {
    const { editSlot } = serveParty(hosted());
    await openRoom();
    await openSeat(6);
    const form = dialog('調整第 6 席');
    expect(form.getByRole('button', { name: '移除英雄' })).toBeTruthy();
    expect(value('最低等級')).toBe('130');
    press('移除箭神', form);
    fill('最低等級', '150');
    save();
    await closed();
    expect(editSlot.mock.calls).toEqual([
      [
        slotId(6),
        { job_class_ids: [112], min_level: 150, max_level: null, note: '' },
        expect.stringMatching(KEY),
      ],
    ]);
    expect(seats()[5]).toBe('關閉調整條件');
    press('第 6 席已關閉，按下後開放招募');
    await waitFor(() => {
      expect(seats()[5]).toBe('06開放英雄 Lv.150+調整條件');
    });
  });

  it('下限大於上限時在欄位下方說明，不能儲存', async () => {
    serveParty(hosted());
    await openRoom();
    await openSeat(5);
    fill('最低等級', '180');
    fill('最高等級', '140');
    expect(dialog('調整第 5 席').getByText('等級下限不可大於上限。')).toBeTruthy();
    expect(button('儲存').disabled).toBe(true);
  });

  it.each([
    ['失去管理權', '你已不是房主，這次修改沒有送出。'],
    ['房間關閉', '房間已關閉，這次修改沒有送出。'],
    ['席位移除', '第 5 席已被刪除，條件沒有儲存。'],
  ])('單席儲存前重讀確認%s，不送出修改並說明原因', async (change, text) => {
    const { state, editSlot, read } = serveParty(hosted());
    await openRoom();
    await openSeat(5);
    fill('空位備註', '缺祈禱');
    const initial = state.party;
    state.party = {
      ...initial,
      revision: initial.revision + 1,
      ...(change === '失去管理權' && { viewer: as({ is_member: true }).viewer }),
      ...(change === '房間關閉' && { status: 'CLOSED' as const }),
      ...(change === '席位移除' && {
        slots: initial.slots.filter((item) => item.id !== slotId(5)),
      }),
    };
    read.mockClear();
    save();
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    await closed();
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    expect(editSlot).not.toHaveBeenCalled();
  });

  it('儲存前有人加入時不送出，說明後可以查看名單', async () => {
    const { editSlot, state } = serveParty(hosted());
    await openRoom();
    await openSeat(5);
    fill('空位備註', '缺祈禱');
    join(state, 5);
    save();
    expect((await dialog('調整第 5 席').findByRole('alert')).textContent).toBe(
      '第 5 席剛有人加入，條件沒有儲存。',
    );
    expect(value('空位備註')).toBe('缺祈禱');
    // 說明在所有欄位的上方。
    expect(screen.getByRole('dialog').textContent).toMatch(/條件沒有儲存。.*職業.*空位備註/);
    press('查看名單');
    await closed();
    expect(seats()[4]).toContain('小莓果');
    expect(editSlot).not.toHaveBeenCalled();
  });

  it('連線中斷時保留內容，重送沿用冪等鍵', async () => {
    const { editSlot } = serveParty(hosted());
    editSlot.mockImplementationOnce(() => HttpResponse.error());
    await openRoom();
    await openSeat(5);
    fill('空位備註', '缺祈禱');
    save();
    await dialog('調整第 5 席').findByRole('alert');
    expect(value('空位備註')).toBe('缺祈禱');
    save();
    await closed();
    expect(editSlot).toHaveBeenCalledTimes(2);
    expect(editSlot.mock.calls[0]?.[2]).toBe(editSlot.mock.calls[1]?.[2]);
    expect(seats()[4]).toContain('缺祈禱');
  });

  it('沒收到結果後才有人加入時，不說成沒有儲存，重送後取得結果', async () => {
    const { editSlot, state } = serveParty(hosted());
    loseResponse(editSlot);
    await openRoom();
    socket();
    await openSeat(5);
    fill('空位備註', '缺祈禱');
    save();
    expect((await dialog('調整第 5 席').findByRole('alert')).textContent).toBe(UNSETTLED);
    expect(dialog('調整第 5 席').getByLabelText('空位備註').matches(':disabled')).toBe(true);
    join(state, 5);
    emit('party.member_joined', { party_id: id, revision: state.party.revision });
    await waitFor(() => {
      expect(seats()[4]).toContain('小莓果');
    });
    expect(dialog('調整第 5 席').getByRole('alert').textContent).toBe(UNSETTLED);
    save();
    await closed();
    expect(editSlot.mock.calls[1]).toEqual(editSlot.mock.calls[0]);
  });

  it('送出前重讀房間失敗時確定沒有儲存，仍可修改，重試時再確認有沒有人加入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { editSlot, read, state } = serveParty(hosted());
    await openRoom();
    await openSeat(5);
    fill('空位備註', '缺祈禱');
    const reply = read.getMockImplementation();
    read.mockImplementation(() => HttpResponse.error());
    save();
    // 讀取失敗會自動重試。
    await advance(30_000);
    expect((await dialog('調整第 5 席').findByRole('alert')).textContent).toBe(
      '無法連線到伺服器，請確認網路後再試',
    );
    expect(dialog('調整第 5 席').getByLabelText('空位備註').matches(':disabled')).toBe(false);
    if (reply) read.mockImplementation(reply);
    join(state, 5);
    save();
    expect(
      await dialog('調整第 5 席').findByText('第 5 席剛有人加入，條件沒有儲存。'),
    ).toBeTruthy();
    expect(editSlot).not.toHaveBeenCalled();
  });

  it.each([
    ['伺服器暫時無法處理', () => problem(503, 'SYSTEM_SHUTTING_DOWN')],
    ['前一次還在處理', () => problem(409, 'REQUEST_IN_PROGRESS')],
  ])('%s時不能再修改，重送沿用同一把冪等鍵', async (_, reply) => {
    const { editSlot } = serveParty(hosted());
    editSlot.mockImplementationOnce(reply);
    await openRoom();
    await openSeat(5);
    fill('空位備註', '缺祈禱');
    save();
    expect((await dialog('調整第 5 席').findByRole('alert')).textContent).toBe(UNSETTLED);
    expect(dialog('調整第 5 席').getByLabelText('空位備註').matches(':disabled')).toBe(true);
    save();
    await closed();
    expect(editSlot).toHaveBeenCalledTimes(2);
    expect(editSlot.mock.calls[1]).toEqual(editSlot.mock.calls[0]);
  });

  it('沒收到結果後失去房主身分時關閉視窗，不說成沒有送出', async () => {
    const { editSlot, state } = serveParty(hosted());
    loseResponse(editSlot);
    await openRoom();
    socket();
    await openSeat(5);
    save();
    await dialog('調整第 5 席').findByText(UNSETTLED);
    state.party = {
      ...state.party,
      revision: 9,
      viewer: { ...state.party.viewer, is_manager: false },
    };
    emit('party.updated', { party_id: id, revision: 9 });
    await closed();
    expect(screen.getByRole('alert').textContent).toBe('你已不是房主。');
    expect(editSlot).toHaveBeenCalledTimes(1);
  });

  it('快速隊伍只能修改備註', async () => {
    const { editSlot } = serveParty(hosted([slot(5), slot(6)], { kind: 'QUICK' }));
    await openRoom();
    await openSeat(5);
    expect(within(screen.getByRole('dialog')).queryByLabelText('職業')).toBeNull();
    expect(within(screen.getByRole('dialog')).queryByLabelText('最低等級')).toBeNull();
    fill('空位備註', '新手可');
    save();
    await closed();
    expect(editSlot.mock.calls[0]?.[1]).toEqual({ note: '新手可' });
  });

  it('途中失去房主身分時關閉視窗並說明沒有送出', async () => {
    const { state } = serveParty(hosted());
    await openRoom();
    socket();
    await openSeat(5);
    state.party = { ...hosted(), revision: 2, viewer: as({ is_member: true }).viewer };
    emit('party.updated', { party_id: id, revision: 2 });
    await closed();
    expect(screen.getByRole('alert').textContent).toBe('你已不是房主，這次修改沒有送出。');
  });

  it('途中房間關閉時關閉視窗並說明沒有送出', async () => {
    const { state } = serveParty(hosted());
    await openRoom();
    socket();
    await openSeat(5);
    state.party = hosted(undefined, { status: 'CLOSED', revision: 2 });
    emit('party.closed', { party_id: id, revision: 2 });
    await closed();
    expect(screen.getByRole('alert').textContent).toBe('房間已關閉，這次修改沒有送出。');
  });
});

const UNSETTLED = '沒有收到儲存結果，再按一次「儲存」才能修改。';

type Handler = (...sent: never[]) => Response | Promise<Response>;

/** 後端已經儲存但回應遺失，之後用同一把鍵重送只重放第一次的結果。 */
function loseResponse(handler: Mock<Handler>) {
  const store: Handler | undefined = handler.getMockImplementation();
  let result: Response | undefined;
  handler.mockImplementationOnce(async (...sent) => {
    result = await store?.(...sent);
    return HttpResponse.error();
  });
  handler.mockImplementationOnce(() => result ?? HttpResponse.error());
}

describe('下載編輯視窗', () => {
  it('第一次開啟時按鈕保持可用，關閉視窗後焦點回到按鈕', async () => {
    serveParty(hosted());
    await openRoom();
    const trigger = button('編輯房間');
    trigger.focus();
    press('編輯房間');
    // 停用會讓瀏覽器移走焦點，jsdom 不會模擬，因此直接確認沒有停用。
    expect(trigger.disabled).toBe(false);
    press('取消', within(await screen.findByRole('dialog', { name: '編輯房間' })));
    await closed();
    expect(document.activeElement).toBe(trigger);
  });

  it('下載期間改按其他操作時，下載完成後不再開啟編輯視窗', async () => {
    serveParty(hosted());
    await openRoom();
    const editor = await vi.importActual('../../features/party/components/room-editor');
    let finish: () => void = () => undefined;
    const download = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.doMock('../../features/party/components/room-editor', async () => {
      await download;
      return editor;
    });
    press('編輯房間');
    press('關閉房間');
    expect(await screen.findByRole('dialog', { name: '關閉房間' })).toBeTruthy();
    await act(async () => {
      finish();
      // 與頁面等的是同一次下載。
      await import('../../features/party/components/room-editor');
    });
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1);
    vi.doUnmock('../../features/party/components/room-editor');
  });

  it('下載失敗時在房間頁說明原因，可以再按一次', async () => {
    serveParty(hosted());
    await openRoom();
    vi.doMock('../../features/party/components/room-editor', () => {
      throw new Error('載入失敗');
    });
    press('編輯房間');
    expect((await screen.findByRole('alert')).textContent).toBe(
      '無法開啟視窗，請重新整理頁面後再試。',
    );
    vi.doUnmock('../../features/party/components/room-editor');
    press('編輯房間');
    expect(await screen.findByRole('dialog', { name: '編輯房間' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('房主的其他角色', () => {
  it('不受條件與審核限制，直接加入選擇的空位', async () => {
    serveMember({ items: [hoshino, amane] });
    const {
      editSlot,
      apply,
      join: enter,
    } = serveParty(
      hosted([slot(5, { job_class_ids: [232], min_level: 200 }), shut], {
        requires_approval: true,
      }),
      { characters: [amane] },
    );
    await openRoom();
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    await waitFor(() => {
      expect(seats()[4]).toBe('05雨音（你的角色）Lv. 45 箭神移除');
    });
    expect(editSlot.mock.calls).toEqual([
      [slotId(5), { character_id: amane.id }, expect.stringMatching(KEY)],
    ]);
    expect(apply).not.toHaveBeenCalled();
    expect(enter).not.toHaveBeenCalled();
  });

  it.each(['管理權消失', '房間關閉'])(
    '替分身選角時%s，收起視窗且不改送一般加入',
    async (change) => {
      serveMember({ items: [hoshino, aoi, amane] });
      const { state, editSlot, join, apply } = serveParty(hosted(), { characters: [aoi, amane] });
      const { client } = await openRoom();
      fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
      await screen.findByRole('dialog', { name: '選擇角色' });
      state.party =
        change === '房間關閉'
          ? { ...state.party, status: 'CLOSED' }
          : {
              ...state.party,
              viewer: { ...state.party.viewer, is_manager: false },
            };
      await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', id] }));
      expect(screen.queryByRole('dialog', { name: '選擇角色' })).toBeNull();
      expect(editSlot).not.toHaveBeenCalled();
      expect(join).not.toHaveBeenCalled();
      expect(apply).not.toHaveBeenCalled();
    },
  );

  it.each(['核對中', '已送出'])('替分身選角確認後%s撤銷，只有已送出才採用回覆', async (stage) => {
    const { state } = serveMember({ items: [hoshino, aoi, amane] });
    const { editSlot, join, apply } = serveParty(hosted(), { characters: [aoi, amane] });
    const { client } = await openRoom();
    socket();
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    const choices = dialog('選擇角色');
    fireEvent.click(choices.getByRole('radio', { name: /雨音/ }));
    const gate = pendingResponse();
    const waiting = stage === '核對中';
    if (waiting) {
      const check = vi.fn(async () => (await gate.promise).clone());
      server.use(http.get(base + '/me', check));
      void client.refetchQueries({ queryKey: ['identity', 'me'] });
      await waitFor(() => {
        expect(check).toHaveBeenCalled();
      });
    } else editSlot.mockImplementationOnce(() => gate.promise);
    press('加入隊伍', choices);
    await waitFor(() => {
      if (waiting) expect(client.isMutating()).toBeGreaterThan(0);
      else expect(editSlot).toHaveBeenCalledOnce();
    });
    emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
    gate.resolve(waiting ? HttpResponse.json(state.me) : problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await screen.findByRole('button', { name: '關閉房間' });
    if (!waiting) await screen.findByText('伺服器發生錯誤，請稍後再試');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(editSlot).toHaveBeenCalledTimes(waiting ? 0 : 1);
    expect(join).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('有多個角色時選擇要加入的角色', async () => {
    serveMember({ items: [hoshino, aoi, amane] });
    const { editSlot } = serveParty(hosted(undefined, { requires_approval: true }), {
      characters: [aoi, amane],
    });
    await openRoom();
    fireEvent.click(await screen.findByRole('button', { name: '加入隊伍，第 5 席' }));
    const choices = dialog('選擇角色');
    expect(choices.getByText('要讓哪個角色加入隊伍？')).toBeTruthy();
    fireEvent.click(choices.getByRole('radio', { name: /雨音/ }));
    press('加入隊伍', choices);
    await waitFor(() => {
      expect(editSlot.mock.calls[0]?.[1]).toEqual({ character_id: amane.id });
    });
  });
});

describe('調整空位', () => {
  const manage = () => dialog('調整空位');

  /** 每個空位的文字，不含按鈕。 */
  function rows() {
    return manage()
      .queryAllByRole('listitem')
      .map((item) => {
        const copy = item.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('button').forEach((extra) => {
          extra.remove();
        });
        return copy.textContent;
      });
  }

  async function openManage() {
    press('調整空位');
    await screen.findByRole('dialog', { name: '調整空位' });
  }

  function setCondition(order: number, values: Record<string, string>) {
    press(`設條件，第 ${String(order)} 席`, manage());
    const scope = dialog(`設定第 ${String(order)} 席條件`);
    for (const [label, text] of Object.entries(values)) fill(label, text, scope);
    press('儲存', scope);
  }

  /** 送出的內容，不含亂數產生的成員編號。 */
  function sent(call: Parameters<ReturnType<typeof serveParty>['replace']> | undefined) {
    return { revision: call?.[0].revision, slots: call?.[0].slots };
  }

  it('列出所有空位，刪除、改條件後一次送出，其他隊員不變', async () => {
    const { replace, state } = serveParty(hosted());
    const members = state.party.slots.map(({ id: key, member }) => ({
      id: key,
      member_id: member?.member_id ?? null,
    }));
    await openRoom();
    await openManage();
    expect(rows()).toEqual(['05主教Lv.120+', '06英雄或箭神Lv.130+ · 關閉']);
    expect(button('儲存').disabled).toBe(true);
    expect(manage().queryByRole('button', { name: '＋ 新增空位' })).toBeNull();
    press('刪除，第 5 席', manage());
    expect(rows()).toEqual(['05英雄或箭神Lv.130+ · 關閉']);
    expect(manage().queryByRole('button', { name: '批次設定' })).toBeNull();
    setCondition(5, { 最低等級: '140', 空位備註: '帶藥水' });
    expect(replace).not.toHaveBeenCalled();
    save();
    await closed();
    expect(replace.mock.calls).toEqual([
      [
        {
          revision: 1,
          base_slots: members,
          slots: [
            { id: slotId(1) },
            { id: slotId(2) },
            { id: slotId(3) },
            { id: slotId(4) },
            {
              id: slotId(6),
              job_class_ids: [112, 312],
              min_level: 140,
              max_level: null,
              note: '帶藥水',
            },
          ],
        },
        expect.stringMatching(KEY),
      ],
    ]);
    expect(seats().slice(3)).toEqual(['04隊員4Lv. 152 箭神踢出', '關閉調整條件']);
  });

  it('可以新增到六席，批次設定只套用到選取的席位', async () => {
    const { replace } = serveParty(hosted([bishop]));
    await openRoom();
    await openManage();
    press('＋ 新增空位', manage());
    expect(rows()).toEqual(['05主教Lv.120+', '06職業不限等級不限']);
    expect(manage().queryByRole('button', { name: '＋ 新增空位' })).toBeNull();
    press('批次設定', manage());
    const batch = dialog('批次設定條件');
    press('05', batch);
    fill('最低等級', '100', batch);
    press('套用', batch);
    expect(rows()).toEqual(['05主教Lv.120+', '06職業不限Lv.100+']);
    save();
    await closed();
    expect(sent(replace.mock.calls[0]).slots?.slice(4)).toEqual([
      { id: slotId(5) },
      { job_class_ids: [], min_level: 100, max_level: null, note: '' },
    ]);
    expect(seats()[5]).toBe('06開放職業不限 Lv.100+調整條件');
  });

  it('改回原本的樣子時視為沒有變更', async () => {
    serveParty(hosted([bishop]));
    await openRoom();
    await openManage();
    setCondition(5, { 最低等級: '140' });
    expect(button('儲存').disabled).toBe(false);
    setCondition(5, { 最低等級: '120' });
    expect(button('儲存').disabled).toBe(true);
    press('＋ 新增空位', manage());
    expect(button('儲存').disabled).toBe(false);
    press('刪除，第 6 席', manage());
    expect(button('儲存').disabled).toBe(true);
  });

  it('儲存前有人加入要刪除的席位時保留成員與其他修改，確認後再送出', async () => {
    const { replace, state } = serveParty(hosted());
    await openRoom();
    await openManage();
    press('刪除，第 5 席', manage());
    setCondition(5, { 最低等級: '140' });
    join(state, 5);
    save();
    expect((await manage().findByText(/第 5 席/, { selector: '[role=alert]' })).textContent).toBe(
      '第 5 席剛有人加入，請確認後再儲存。',
    );
    expect(rows()).toEqual(['06英雄或箭神Lv.140+ · 關閉']);
    // 看過最新名單前不自動重送。
    expect(replace).toHaveBeenCalledTimes(1);
    save();
    await closed();
    expect(sent(replace.mock.calls[1])).toEqual({
      revision: 2,
      slots: [
        { id: slotId(1) },
        { id: slotId(2) },
        { id: slotId(3) },
        { id: slotId(4) },
        { id: slotId(5) },
        { id: slotId(6), job_class_ids: [112, 312], min_level: 140, max_level: null, note: '' },
      ],
    });
    expect(replace.mock.calls[0]?.[1]).not.toBe(replace.mock.calls[1]?.[1]);
    expect(seats()[4]).toContain('小莓果');
  });

  it('編輯途中收到有人加入時立即更新並說明，設定中的內容不受影響', async () => {
    const { state } = serveParty(hosted());
    await openRoom();
    socket();
    await openManage();
    press('設條件，第 6 席', manage());
    fill('最低等級', '140');
    join(state, 5);
    emit('party.member_joined', { party_id: id, revision: 2 });
    await waitFor(() => {
      expect(seats()[4]).toContain('小莓果');
    });
    expect(value('最低等級')).toBe('140');
    save();
    expect(manage().getByRole('alert').textContent).toBe('第 5 席剛有人加入，請確認後再儲存。');
    expect(rows()).toEqual(['06英雄或箭神Lv.140+ · 關閉']);
  });

  it('同時有兩席加入時一起說明，沒有空位可改時不能儲存', async () => {
    const { state } = serveParty(hosted());
    await openRoom();
    socket();
    await openManage();
    press('刪除，第 5 席', manage());
    join(state, 5);
    join(state, 6, peach);
    emit('party.member_joined', { party_id: id, revision: 3 });
    expect((await manage().findByRole('alert')).textContent).toBe(
      '第 5、6 席剛有人加入，請確認後再儲存。',
    );
    expect(rows()).toEqual([]);
    expect(button('儲存').disabled).toBe(true);
  });

  it('名單有其他變動而沒有儲存時說明，保留修改後再送出', async () => {
    const { replace, state } = serveParty(hosted([bishop]));
    await openRoom();
    await openManage();
    setCondition(5, { 最低等級: '140' });
    state.party = { ...state.party, revision: 5, title: '炎魔三場' };
    save();
    expect((await manage().findByRole('alert')).textContent).toBe('名單剛有變動，請確認後再儲存。');
    await screen.findByText('炎魔三場');
    save();
    await closed();
    expect(sent(replace.mock.calls[1]).revision).toBe(5);
    expect(seats()[4]).toContain('Lv.140+');
  });

  it('沒收到結果時不能再修改，再按儲存沿用同一把冪等鍵，不會多一席', async () => {
    const { replace } = serveParty(hosted([]));
    loseResponse(replace);
    await openRoom();
    await openManage();
    press('＋ 新增空位', manage());
    save();
    expect((await manage().findByRole('alert')).textContent).toBe(UNSETTLED);
    // 重讀到已經存好的空位，也不重複列出。
    await waitFor(() => {
      expect(seats()).toHaveLength(5);
    });
    expect(rows()).toEqual(['05職業不限等級不限']);
    for (const name of ['＋ 新增空位', '刪除，第 5 席', '設條件，第 5 席']) {
      expect(manage().getByRole('button', { name }).matches(':disabled')).toBe(true);
    }
    save();
    await closed();
    expect(replace).toHaveBeenCalledTimes(2);
    expect(replace.mock.calls[1]).toEqual(replace.mock.calls[0]);
    expect(seats()).toHaveLength(5);
  });

  it('沒收到結果而後端其實沒有儲存時，重送後保留修改並說明名單變動', async () => {
    const { replace, state } = serveParty(hosted());
    replace.mockImplementationOnce(() => HttpResponse.error());
    await openRoom();
    await openManage();
    press('刪除，第 5 席', manage());
    setCondition(5, { 最低等級: '140' });
    join(state, 5);
    save();
    expect((await manage().findByRole('alert')).textContent).toBe(UNSETTLED);
    await waitFor(() => {
      expect(seats()[4]).toContain('小莓果');
    });
    save();
    expect(await manage().findByText('第 5 席剛有人加入，請確認後再儲存。')).toBeTruthy();
    expect(rows()).toEqual(['06英雄或箭神Lv.140+ · 關閉']);
    expect(manage().getByRole('button', { name: '刪除，第 6 席' }).matches(':disabled')).toBe(
      false,
    );
  });

  it('六席都有人時不顯示調整空位', async () => {
    serveParty(hosted([slot(5, mine(berry)), slot(6, mine(peach))]));
    await openRoom();
    expect(button('編輯房間')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '調整空位' })).toBeNull();
  });

  it('快速隊伍的空位只設定備註', async () => {
    const { replace } = serveParty(hosted([slot(5)], { kind: 'QUICK' }));
    await openRoom();
    await openManage();
    press('＋ 新增空位', manage());
    press('設條件，第 6 席', manage());
    expect(within(screen.getByRole('dialog')).queryByLabelText('最低等級')).toBeNull();
    fill('空位備註', '新手可');
    save();
    save();
    await closed();
    expect(sent(replace.mock.calls[0]).slots?.slice(4)).toEqual([
      { id: slotId(5) },
      { note: '新手可' },
    ]);
  });
});

describe('編輯房間', () => {
  const form = () => dialog('編輯房間');

  async function openSettings() {
    press('編輯房間');
    await screen.findByRole('dialog', { name: '編輯房間' });
    await form().findByRole('option', { name: '殘暴炎魔' });
  }

  it('帶入目前的設定，只送出改過的欄位，即時隊伍沒有出發時間', async () => {
    const { edit } = serveParty(hosted(undefined, { channel: '12', note: '打兩場' }));
    await openRoom();
    await openSettings();
    expect(value('房間名稱')).toBe('炎魔兩場');
    expect(value('房間類型')).toBe('BOSS');
    expect(value('挑戰目標')).toBe(zakum.id);
    expect(value('遊戲頻道')).toBe('12');
    expect(value('招募備註')).toBe('打兩場');
    expect(form().getByRole('button', { name: '開放' }).getAttribute('aria-pressed')).toBe('true');
    for (const label of ['出發時間', '席位數']) expect(form().queryByLabelText(label)).toBeNull();
    expect(form().queryByRole('button', { name: '快速隊伍' })).toBeNull();
    fill('房間名稱', ' 炎魔三場 ');
    fill('遊戲頻道', '');
    save();
    await closed();
    expect(edit.mock.calls).toEqual([
      [{ title: '炎魔三場', channel: null }, expect.stringMatching(KEY)],
    ]);
    expect(await screen.findByText('炎魔三場')).toBeTruthy();
  });

  it('沒有變更時直接關閉，不送出', async () => {
    const { edit } = serveParty(hosted());
    await openRoom();
    await openSettings();
    save();
    await closed();
    expect(edit).not.toHaveBeenCalled();
  });

  it('更換類型與目標時一起送出三種目標', async () => {
    const { edit } = serveParty(hosted());
    await openRoom();
    await openSettings();
    fill('挑戰目標', papulatus.id);
    fill('房間類型', 'TRAINING');
    fireEvent.click(await form().findByRole('button', { name: '挑戰目標：選擇地圖' }));
    fireEvent.click(form().getByRole('option', { name: /大菇菇/ }));
    save();
    await closed();
    expect(edit.mock.calls[0]?.[0]).toEqual({
      type: 'TRAINING',
      target_map_id: 1001,
      target_raid_id: null,
      target_custom_name: null,
    });
  });

  it('目標不在主檔時仍顯示名稱，可以修改其他欄位', async () => {
    const { edit } = serveParty(
      hosted(undefined, {
        target: { name: '自訂王', raid_target_id: null, map_id: null, custom_name: '自訂王' },
      }),
    );
    await openRoom();
    await openSettings();
    const target = form().getByLabelText<HTMLSelectElement>('挑戰目標');
    expect(target.selectedOptions[0]?.textContent).toBe('自訂王');
    fill('房間名稱', '改名');
    save();
    await closed();
    expect(edit.mock.calls[0]?.[0]).toEqual({ title: '改名' });
  });

  it.each([
    {
      kind: 'BOSS',
      type: 'BOSS',
      raid_target_id: '01a23ecd-3333-7000-8000-000000000099',
      map_id: null,
    },
    { kind: '練功地圖', type: 'TRAINING', raid_target_id: null, map_id: 9999 },
  ] as const)(
    '$kind 已從主檔停用時仍顯示名稱，沒有修改就不送出目標',
    async ({ type, raid_target_id, map_id }) => {
      const { edit } = serveParty(
        hosted(undefined, {
          type,
          target: { name: '停用的目標', raid_target_id, map_id, custom_name: null },
        }),
      );
      await openRoom();
      press('編輯房間');
      await screen.findByRole('dialog', { name: '編輯房間' });
      if (type === 'BOSS') {
        await form().findByRole('option', { name: '殘暴炎魔' });
        const target = form().getByLabelText<HTMLSelectElement>('挑戰目標');
        expect(target.selectedOptions[0]?.textContent).toBe('停用的目標');
      } else {
        const target = form().getByRole<HTMLButtonElement>('button', {
          name: '挑戰目標：停用的目標',
        });
        await waitFor(() => {
          expect(target.disabled).toBe(false);
        });
        expect(target.textContent).toBe('停用的目標');
      }
      fill('房間名稱', '改名');
      save();
      await closed();
      expect(edit.mock.calls[0]?.[0]).toEqual({ title: '改名' });
    },
  );

  it('密碼房改成開放而沒收到結果時不能改回密碼，重送後關閉視窗', async () => {
    const { edit } = serveParty(hosted(undefined, { requires_password: true }));
    loseResponse(edit);
    await openRoom();
    await openSettings();
    press('開放', form());
    save();
    expect((await form().findByRole('alert')).textContent).toBe(UNSETTLED);
    for (const name of ['開放', '密碼', '審核']) {
      expect(form().getByRole('button', { name }).matches(':disabled')).toBe(true);
    }
    save();
    await closed();
    expect(edit).toHaveBeenCalledTimes(2);
    expect(edit.mock.calls[1]).toEqual(edit.mock.calls[0]);
    expect(screen.queryByText('需密碼')).toBeNull();
  });

  it('沒收到結果後房間關閉，重送被拒絕時不說成沒有送出', async () => {
    const { edit, state } = serveParty(hosted());
    loseResponse(edit);
    await openRoom();
    await openSettings();
    fill('房間名稱', '改名');
    save();
    await form().findByText(UNSETTLED);
    // 後端重放前先檢查房間與管理資格，拿不到第一次的結果。
    edit.mockReset();
    edit.mockImplementationOnce(() => {
      state.party = { ...state.party, status: 'CLOSED', revision: 9 };
      return problem(404, 'PARTY_NOT_FOUND');
    });
    save();
    await closed();
    await shown('隊伍已關閉');
    expect(screen.getByRole('alert').textContent).toBe('房間資格剛有變動。');
  });

  it('重送得知第一次就被拒絕時，說明原因並恢復編輯', async () => {
    const { edit } = serveParty(hosted());
    loseResponse(edit);
    await openRoom();
    await openSettings();
    fill('房間名稱', '改名');
    save();
    await form().findByText(UNSETTLED);
    edit.mockReset();
    edit.mockImplementationOnce(() => {
      const response = problem(403, 'ACCESS_FORBIDDEN');
      response.headers.set('Idempotent-Replayed', 'true');
      return response;
    });
    save();
    expect((await form().findByText('你沒有權限執行這個操作')).getAttribute('role')).toBe('alert');
    expect(form().getByLabelText('房間名稱').matches(':disabled')).toBe(false);
  });

  it('沒收到結果期間預約時間已過，仍以原本的內容重送', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-24T13:00:00Z') });
    const { edit } = serveParty(
      hosted(undefined, { timing: 'SCHEDULED', scheduled_at: '2026-12-26T13:30:00Z' }),
    );
    loseResponse(edit);
    await openRoom();
    await openSettings();
    fill('預約時間', '2026-12-24T21:02');
    save();
    await form().findByText(UNSETTLED);
    await advance(180_000);
    save();
    await closed();
    expect(edit).toHaveBeenCalledTimes(2);
    expect(edit.mock.calls[1]).toEqual(edit.mock.calls[0]);
  });

  it('操作太頻繁時仍可修改，但先前沒收到結果時要等重送', async () => {
    const { edit } = serveParty(hosted());
    edit.mockImplementationOnce(() => limited(undefined, 1));
    await openRoom();
    await openSettings();
    fill('房間名稱', '改名');
    save();
    await form().findByRole('alert');
    expect(form().getByLabelText('房間名稱').matches(':disabled')).toBe(false);
    edit.mockImplementationOnce(() => HttpResponse.error());
    await waitFor(
      () => {
        expect(button('儲存').disabled).toBe(false);
      },
      { timeout: 3000 },
    );
    save();
    await form().findByText(UNSETTLED);
    edit.mockImplementationOnce(() => limited(undefined, 1));
    save();
    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(3);
    });
    await form().findByRole('button', { name: /秒/ });
    expect(form().getByLabelText('房間名稱').matches(':disabled')).toBe(true);
  });

  it('離線時在最上方說明原因，不能儲存', async () => {
    serveParty(hosted());
    await openRoom();
    await openSettings();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    try {
      const reason = form().getByText('目前離線，恢復連線後就能繼續。');
      expect(
        reason.compareDocumentPosition(form().getByLabelText('房間名稱')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(button('儲存').disabled).toBe(true);
    } finally {
      // 畫面卸載前就要恢復連線，否則之後的測試仍當成離線。
      online.mockRestore();
      act(() => {
        window.dispatchEvent(new Event('online'));
      });
    }
  });

  it('審核改成密碼時說明待審申請會取消，密碼必填，改回審核後不再說明', async () => {
    const { edit } = serveParty(hosted(undefined, { requires_approval: true }), {
      queue: [application(berry, 5), application(peach, 5)],
    });
    await openRoom();
    await screen.findByRole('button', { name: '待審申請 2' });
    await openSettings();
    press('密碼', form());
    expect(form().getByRole('status').textContent).toBe('儲存後，2 筆待審申請會取消。');
    press('審核', form());
    expect(form().queryByRole('status')).toBeNull();
    press('密碼', form());
    save();
    expect((await form().findByRole('alert')).textContent).toBe('請輸入房間密碼。');
    expect(edit).not.toHaveBeenCalled();
    fill('房間密碼', 'mushroom');
    save();
    await closed();
    expect(edit.mock.calls).toEqual([
      [
        { requires_password: true, requires_approval: false, password: 'mushroom' },
        expect.stringMatching(KEY),
      ],
    ]);
  });

  it('密碼房的密碼留空時沿用，填寫時只更換密碼，畫面與快取都沒有原本的密碼', async () => {
    const { edit } = serveParty(
      hosted(undefined, { requires_password: true, password: 'old-secret' }),
    );
    const { client } = await openRoom();
    await openSettings();
    expect(value('房間密碼')).toBe('');
    expect(form().getByLabelText('房間密碼').getAttribute('placeholder')).toBe('不變更');
    fill('招募備註', '第二場');
    save();
    await closed();
    await openSettings();
    fill('房間密碼', 'new-secret');
    save();
    await closed();
    expect(edit.mock.calls.map(([body]) => body)).toEqual([
      { note: '第二場' },
      { password: 'new-secret' },
    ]);
    const cached = JSON.stringify([
      client
        .getQueryCache()
        .getAll()
        .map(({ state }) => state.data),
      client
        .getMutationCache()
        .getAll()
        .map(({ state }) => state),
    ]);
    expect(cached).not.toMatch(/old-secret|new-secret/);
  });

  it('從密碼改成審核時在同一次送出切換', async () => {
    const { edit } = serveParty(hosted(undefined, { requires_password: true }));
    await openRoom();
    await openSettings();
    fill('房間密碼', 'unused');
    press('審核', form());
    save();
    await closed();
    expect(edit.mock.calls[0]?.[0]).toEqual({ requires_password: false, requires_approval: true });
  });

  it('預約隊伍帶入臺灣時間，可以改時間或改成立即出發', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-24T13:00:00Z') });
    const { edit } = serveParty(
      hosted(undefined, { timing: 'SCHEDULED', scheduled_at: '2026-12-26T13:30:00Z' }),
    );
    await openRoom();
    await openSettings();
    expect(value('預約時間')).toBe('2026-12-26T21:30');
    fill('預約時間', '2026-12-24T20:59');
    save();
    expect((await form().findByRole('alert')).textContent).toBe('預約時間必須晚於現在。');
    fill('預約時間', '2026-12-26T22:00');
    save();
    await closed();
    await openSettings();
    fill('出發時間', 'IMMEDIATE');
    expect(form().queryByLabelText('預約時間')).toBeNull();
    save();
    await closed();
    expect(edit.mock.calls.map(([body]) => body)).toEqual([
      { scheduled_at: '2026-12-26T22:00:00+08:00' },
      { scheduled_at: null },
    ]);
  });

  it('預約時間已過而沒有修改時，仍可修改其他欄位', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-24T13:00:00Z') });
    const { edit } = serveParty(
      hosted(undefined, { timing: 'SCHEDULED', scheduled_at: '2026-12-24T12:30:00Z' }),
    );
    await openRoom();
    await openSettings();
    fill('遊戲頻道', '7');
    save();
    await closed();
    expect(edit.mock.calls[0]?.[0]).toEqual({ channel: '7' });
  });

  it('後端指出欄位有誤時標示該欄位，其他失敗在最上方說明，內容都保留', async () => {
    const { edit } = serveParty(hosted());
    const code = 'PARTY_INVALID';
    edit
      .mockImplementationOnce(() =>
        HttpResponse.json(
          { status: 400, code, errors: [{ field: 'title', code, message: '名稱不可使用' }] },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      )
      .mockImplementationOnce(() => problem(409, 'PARTY_ACTIVITY_CONFLICT'));
    await openRoom();
    await openSettings();
    fill('房間名稱', '改名');
    save();
    expect(await form().findByText('名稱不可使用')).toBeTruthy();
    expect(form().getByLabelText('房間名稱').getAttribute('aria-invalid')).toBe('true');
    fill('房間名稱', '再改名');
    save();
    await form().findByText('你已有角色在其他即時隊伍，請先離開那支隊伍。');
    expect(screen.getByRole('dialog').textContent).toMatch(/請先離開那支隊伍。.*房間名稱/);
    expect(value('房間名稱')).toBe('再改名');
  });

  it('送出期間不能重複送出或關閉，操作太頻繁時倒數', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { edit } = serveParty(hosted());
    const gate = pendingResponse();
    edit.mockImplementationOnce(() => gate.promise);
    await openRoom();
    await openSettings();
    fill('房間名稱', '改名');
    save();
    const sending = await form().findByRole<HTMLButtonElement>('button', { name: '處理中…' });
    expect(sending.disabled).toBe(true);
    expect(form().getByRole<HTMLButtonElement>('button', { name: '取消' }).disabled).toBe(true);
    gate.resolve(limited());
    expect(await form().findByRole('button', { name: /30 秒/ })).toBeTruthy();
    await advance(31_000);
    save();
    await closed();
    expect(edit).toHaveBeenCalledTimes(2);
    expect(edit.mock.calls[0]?.[1]).toBe(edit.mock.calls[1]?.[1]);
  });

  it('儲存被拒且已不是房主時關閉視窗，說明後端的結果', async () => {
    const { edit, state } = serveParty(hosted());
    await openRoom();
    await openSettings();
    fill('房間名稱', '改名');
    edit.mockImplementationOnce(() => {
      state.party = { ...hosted(), revision: 2, viewer: as({ is_member: true }).viewer };
      return problem(403, 'ACCESS_FORBIDDEN');
    });
    save();
    await closed();
    await shown('隊伍房間');
    expect(screen.getByRole('alert').textContent).toBe('你沒有權限執行這個操作');
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    expect(edit).toHaveBeenCalledOnce();
  });

  it('按取消不送出，再次開啟時帶入最新的設定', async () => {
    const { edit, state } = serveParty(hosted());
    await openRoom();
    socket();
    await openSettings();
    fill('房間名稱', '改名');
    press('取消', form());
    await closed();
    state.party = { ...state.party, title: '炎魔四場', revision: 2 };
    emit('party.updated', { party_id: id, revision: 2 });
    await screen.findByText('炎魔四場');
    await openSettings();
    expect(value('房間名稱')).toBe('炎魔四場');
    expect(edit).not.toHaveBeenCalled();
    await act(() => Promise.resolve());
  });
});

describe('三種編輯視窗儲存時', () => {
  const editors = [
    {
      name: '編輯房間',
      open: '編輯房間',
      write: 'edit',
      change: () => {
        fill('房間名稱', '改名');
      },
    },
    {
      name: '調整第 5 席',
      open: '調整條件，第 5 席',
      write: 'editSlot',
      change: () => {
        fill('空位備註', '缺祈禱');
      },
    },
    {
      name: '調整空位',
      open: '調整空位',
      write: 'replace',
      change: () => {
        press('刪除，第 5 席', dialog('調整空位'));
      },
    },
  ] as const;

  async function edit({ name, open, change }: (typeof editors)[number]) {
    await openRoom();
    press(open);
    await screen.findByRole('dialog', { name });
    change();
  }

  it.each(editors)('$name：後端回成功但內容沒有收完，視為已儲存', async (editor) => {
    const write: Mock<Handler> = serveParty(hosted())[editor.write];
    const store: Handler | undefined = write.getMockImplementation();
    write.mockImplementationOnce(async (...sent) => {
      await store?.(...sent);
      return new HttpResponse('{"id":', { headers: { 'Content-Type': 'application/json' } });
    });
    await edit(editor);
    save();
    await closed();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it.each(editors)('$name：登入已失效時關閉視窗，要求重新登入', async (editor) => {
    const write: Mock<Handler> = serveParty(hosted())[editor.write];
    write.mockImplementationOnce(() => {
      server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
      return problem(401, 'ACCESS_SESSION_REQUIRED');
    });
    await edit(editor);
    save();
    await screen.findByText('登入狀態已過期，請重新登入。');
    expect(screen.queryByRole('dialog', { name: editor.name })).toBeNull();
    expect(screen.queryByText(/沒有送出/)).toBeNull();
  });
});
