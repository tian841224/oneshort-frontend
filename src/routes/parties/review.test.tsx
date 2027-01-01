import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  base,
  limited,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../../features/identity/fixtures';
import { application, party, serveParty, slot, slotId } from '../../features/party/fixtures';
import { advance, button, dialog, openApp } from '../../mocks/app';
import { server } from '../../mocks/server';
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
const berry = { ...amane, id: 'berry', name: '小莓果', job_class_id: 232, level: 145 };
const peach = { ...amane, id: 'peach', name: '白桃氣泡', job_class_id: 232, level: 141 };
const host = slot(1, mine(hoshino, { role: 'LEADER' }));

/** 已刪除的角色停用且沒有代碼，但保留隊伍的席位。 */
function deleted(character: (typeof roles)['hoshino']) {
  return { ...character, is_active: false, player_code: null };
}

setUpPartyPage();

/** 本人（星野凜）是隊長的審核房。 */
function hosted(slots: Party['slots'], overrides: Partial<Party> = {}) {
  return {
    ...as({ is_member: true, is_manager: true }, { requires_approval: true, ...overrides }),
    slots: [host, ...slots],
  };
}

function notify(type: string, data: object = {}) {
  emit(
    'notification.created',
    {
      notification_id: 'n',
      type,
      data: { party_id: id, ...data },
      actor: null,
      created_at: '2026-12-24T12:00:00Z',
    },
    'account:1',
  );
}

describe('審核申請', () => {
  const review = () => dialog('審核申請');
  const applicants = () =>
    review()
      .queryAllByRole('listitem')
      .map((item) => within(item).getByText(/^(小莓果|白桃氣泡)$/).textContent);

  function serveQueue(slots = [slot(5, { job_class_ids: [232], min_level: 120 }), slot(6)]) {
    serveMember();
    return serveParty(hosted(slots), {
      queue: [application(berry, 6), application(peach, 5)],
    });
  }

  it.each(['本人降職', '幹部房撤權', '幹部房前綴撤權'])(
    '首次讀取公會詳情期間收到%s，舊回覆不能恢復管理操作',
    async (event) => {
      const { state } = serveMember();
      const guildId = '01a23ecd-4444-7000-8000-000000000001';
      const options = { scope: 'GUILD' as const, guild_id: guildId, requires_approval: true };
      const { read } = serveParty(as({}, options), { queue: [application(berry, 6)] });
      const gate = pendingResponse();
      read.mockImplementationOnce(() => gate.promise);
      const { client } = await openApp(path);
      try {
        await waitFor(() => {
          expect(read).toHaveBeenCalledOnce();
        });
        socket();
        if (event === '本人降職')
          emit(
            'guild.member_role_changed',
            {
              guild_id: guildId,
              account_id: state.me.account.id,
              role: 'MEMBER',
            },
            'guild:' + guildId,
          );
        else {
          const room = 'guild:' + guildId + ':officers';
          emit(
            'subscription.revoked',
            event === '幹部房撤權' ? { room } : { room_prefixes: [room] },
            'account:1',
          );
        }
      } finally {
        gate.resolve(HttpResponse.json(as({ is_manager: true }, options)));
      }
      await shown('隊伍詳情');
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      expect(read.mock.calls.length).toBeGreaterThan(1);
      expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
      expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    },
  );

  it.each(['本人降職', '幹部房撤權', '幹部房前綴撤權'])(
    '公會審核清單收到%s時立即撤下，重讀失敗不恢復管理操作',
    async (event) => {
      const { state } = serveMember();
      const guildId = '01a23ecd-4444-7000-8000-000000000001';
      const { read } = serveParty(
        as(
          { is_manager: true },
          {
            scope: 'GUILD',
            guild_id: guildId,
            requires_approval: true,
          },
        ),
        { queue: [application(berry, 6), application(peach, 5)] },
      );
      const { client } = await openReview();
      await review().findByText('小莓果');
      socket();
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      const gate = pendingResponse();
      const reload = vi.fn(() => gate.promise);
      read.mockImplementation(reload);
      try {
        if (event === '本人降職')
          emit(
            'guild.member_role_changed',
            {
              guild_id: guildId,
              account_id: state.me.account.id,
              role: 'MEMBER',
            },
            'guild:' + guildId,
          );
        else {
          const room = 'guild:' + guildId + ':officers';
          emit(
            'subscription.revoked',
            event === '幹部房撤權' ? { room } : { room_prefixes: [room] },
            'account:1',
          );
        }
        await waitFor(() => {
          expect(screen.queryByText('小莓果')).toBeNull();
          expect(screen.queryByRole('button', { name: '待審申請 2' })).toBeNull();
          expect(reload).toHaveBeenCalled();
        });
      } finally {
        gate.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
      }
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByText('小莓果')).toBeNull();
    },
  );

  async function openReview() {
    const app = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '待審申請 2' }));
    return app;
  }

  it.each([
    ['公會待審清單先回覆拒絕', 403],
    ['公會待審清單先回覆拒絕', 404],
    ['公開房待審先遭拒', 403],
    ['公開房待審先遭拒', 404],
  ] as const)('%s %i 時，立即撤下申請人與管理入口，不等舊詳情回覆', async (scenario, status) => {
    serveMember();
    const options = {
      ...(scenario.startsWith('公會') && {
        scope: 'GUILD' as const,
        guild_id: '01a23ecd-4444-7000-8000-000000000001',
      }),
      requires_approval: true,
    };
    const previous = as({ is_manager: true }, options);
    const { list, read } = serveParty(previous, {
      queue: [application(berry, 6), application(peach, 5)],
    });
    const { client } = await openReview();
    await review().findByText('小莓果');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const old = pendingResponse();
    const latest = pendingResponse();
    read.mockImplementationOnce(() => old.promise).mockImplementation(() => latest.promise);
    list.mockImplementation(() =>
      problem(status, status === 403 ? 'ACCESS_FORBIDDEN' : 'PARTY_NOT_FOUND'),
    );
    try {
      act(() => {
        void client.invalidateQueries({ queryKey: ['party'] });
      });
      await waitFor(() => {
        expect(screen.queryByText('小莓果')).toBeNull();
        expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
      });
    } finally {
      old.resolve(HttpResponse.json(previous));
      latest.resolve(HttpResponse.json(as({}, options)));
    }
    await shown('隊伍詳情');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
  });

  it('沒有待審申請時不顯示入口，收到新申請或申請人取消時更新件數', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { state } = serveParty(hosted([slot(5)]));
    await openApp(path);
    await shown('隊伍房間');
    socket();
    await screen.findByText('（你的角色）');
    expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
    const sent = application(berry, 5);
    state.queue = [sent];
    emit('party.application_created', { party_id: id, application_id: sent.id });
    expect(await screen.findByRole('button', { name: '待審申請 1' })).toBeTruthy();
    state.queue = [];
    emit('party.application_cancelled', { party_id: id, application_id: sent.id });
    await advance(2000);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
    });
  });

  it('第一次讀取待審申請期間有人申請，不採用較早的結果', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { list, state } = serveParty(hosted([slot(5)]));
    const gate = pendingResponse();
    list.mockImplementationOnce(() => gate.promise);
    await openApp(path);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(1);
    });
    socket();
    const sent = application(berry, 5);
    state.queue = [sent];
    emit('party.application_created', { party_id: id, application_id: sent.id });
    await advance(50);
    gate.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    await advance(2000);
    expect(await screen.findByRole('button', { name: '待審申請 1' })).toBeTruthy();
  });

  it('不是管理者，或房間不需審核時不讀取待審申請', async () => {
    serveMember();
    const { list, state } = serveParty(as({ is_member: true }, { requires_approval: true }));
    await openApp(path);
    await shown('隊伍房間');
    socket();
    state.party = { ...hosted([slot(5)], { requires_approval: false }), revision: 2 };
    emit('party.updated', { party_id: id, revision: 2 });
    await screen.findByRole('button', { name: '關閉房間' });
    expect(list).not.toHaveBeenCalled();
  });

  it('逐筆列出名稱、等級職業、時間、席位與條件', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-24T13:00:00Z') });
    serveMember();
    serveParty(hosted([slot(5, { job_class_ids: [232], min_level: 120 }), slot(6)]), {
      queue: [
        application(berry, 6),
        { ...application(peach, 5), created_at: '2026-12-23T12:48:00Z' },
      ],
    });
    await openReview();
    const [first, second] = review().getAllByRole('listitem');
    for (const text of ['小莓果', 'Lv. 145 主教', '20:46', '第 6 席 · 職業與等級不限'])
      expect(first?.textContent).toContain(text);
    for (const text of ['白桃氣泡', 'Lv. 141 主教', '12/23 20:48', '第 5 席 · 主教 Lv.120+'])
      expect(second?.textContent).toContain(text);
  });

  it('接受後留在視窗，顯示實際加入的席位，待審與席位同時更新', async () => {
    const { review: send } = serveQueue();
    await openReview();
    fireEvent.click(review().getByRole('button', { name: '接受小莓果' }));
    // 申請的是第 6 席，實際席位由後端決定。
    expect(await review().findByText('小莓果已加入第 5 席。')).toBeTruthy();
    expect(review().getByRole('status').textContent).toBe('小莓果已加入第 5 席。');
    expect(send.mock.calls).toEqual([[expect.any(String), 'accept', expect.stringMatching(KEY)]]);
    expect(applicants()).toEqual(['白桃氣泡']);
    expect(seats()[1]).toContain('小莓果');
    fireEvent.click(review().getByRole('button', { name: '接受白桃氣泡' }));
    expect(await review().findByText('白桃氣泡已加入第 6 席。')).toBeTruthy();
    expect(review().getByText('目前沒有待審申請。')).toBeTruthy();
    expect(review().queryByText('小莓果已加入第 5 席。')).toBeNull();
    fireEvent.click(review().getByRole('button', { name: '關閉' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
  });

  it('婉拒後移除該筆，不再確認', async () => {
    const { review: send } = serveQueue();
    await openReview();
    fireEvent.click(review().getByRole('button', { name: '婉拒小莓果' }));
    await waitFor(() => {
      expect(applicants()).toEqual(['白桃氣泡']);
    });
    expect(send.mock.calls[0]?.[1]).toBe('reject');
    expect(review().queryByRole('alert')).toBeNull();
    expect(seats()[1]).not.toContain('小莓果');
  });

  it('申請人已加入其他即時隊伍時說明，不顯示加入成功', async () => {
    const { review: send, state } = serveQueue();
    send.mockImplementationOnce((applicationId) => {
      const [first] = state.queue;
      state.queue = state.queue.filter((item) => item.id !== applicationId);
      return HttpResponse.json({
        ...first,
        party_id: id,
        character_id: berry.id,
        status: 'CANCELLED',
        decided_at: '2026-12-24T13:00:00Z',
      });
    });
    await openReview();
    fireEvent.click(review().getByRole('button', { name: '接受小莓果' }));
    expect(await review().findByText('小莓果已加入其他即時隊伍，申請已取消。')).toBeTruthy();
    expect(applicants()).toEqual(['白桃氣泡']);
  });

  it.each([
    [409, 'PARTY_APPLICATION_NOT_PENDING', '小莓果的申請已取消或處理過。', true],
    [404, 'PARTY_APPLICATION_NOT_FOUND', '小莓果的申請已取消或處理過。', true],
    [409, 'PARTY_NO_COMPATIBLE_SLOT', '目前沒有適合小莓果的空位。', false],
    [409, 'PARTY_APPLICANT_UNAVAILABLE', '小莓果已停用或刪除，目前無法加入。', false],
    [403, 'PARTY_KICK_LIMIT_REACHED', '小莓果已多次被移出這間房，無法再加入。', false],
    [409, 'PARTY_CONCURRENT_CHANGE', '房間剛有變動，請再試一次。', false],
  ] as const)('審核時回 %i %s 說明原因並更新清單', async (status, code, text, gone) => {
    const { review: send, state } = serveQueue();
    send.mockImplementationOnce(() => {
      if (gone) state.queue = state.queue.slice(1);
      return problem(status, code);
    });
    await openReview();
    fireEvent.click(review().getByRole('button', { name: '接受小莓果' }));
    expect((await review().findByRole('alert')).textContent).toBe(text);
    await waitFor(() => {
      expect(applicants()).toEqual(gone ? ['白桃氣泡'] : ['小莓果', '白桃氣泡']);
    });
  });

  it('送出期間不能重複按或關閉，連線中斷後重按沿用冪等鍵，改按婉拒換新', async () => {
    const { review: send } = serveQueue();
    const gate = pendingResponse();
    send.mockImplementationOnce(() => gate.promise);
    await openReview();
    fireEvent.click(review().getByRole('button', { name: '接受小莓果' }));
    await waitFor(() => {
      expect(send).toHaveBeenCalledTimes(1);
    });
    for (const item of review().getAllByRole<HTMLButtonElement>('button'))
      expect(item.disabled).toBe(true);
    send.mockImplementationOnce(() => HttpResponse.error());
    gate.resolve(HttpResponse.error());
    await review().findByRole('alert');
    fireEvent.click(review().getByRole('button', { name: '接受小莓果' }));
    await waitFor(() => {
      expect(send).toHaveBeenCalledTimes(2);
    });
    await review().findByRole('alert');
    fireEvent.click(review().getByRole('button', { name: '婉拒小莓果' }));
    await waitFor(() => {
      expect(applicants()).toEqual(['白桃氣泡']);
    });
    const keys = send.mock.calls.map(([, , key]) => key);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('操作太頻繁時倒數，期間不能再送出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { review: send } = serveQueue();
    send.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openReview();
    fireEvent.click(review().getByRole('button', { name: '接受小莓果' }));
    expect(await review().findByText('30 秒後可重試')).toBeTruthy();
    const again = () => review().getByRole<HTMLButtonElement>('button', { name: '接受小莓果' });
    expect(again().disabled).toBe(true);
    await advance(30_000);
    expect(again().disabled).toBe(false);
  });

  it.each(['關閉房間', '踢出森野', '移除青嵐', '待審申請 1'])(
    '管理資格重讀失效時收起%s並清除名單，不影響普通會員',
    async (name) => {
      const { state: identity } = serveMember();
      const guest = slot(2, mine({ ...amane, id: 'mori', name: '森野' }));
      const { state, close, kick, leave } = serveParty(
        hosted([guest, slot(3, mine(aoi)), slot(4)]),
        { queue: [application(berry, 4)] },
      );
      const { client } = await openApp(path);
      const key = ['party', 'applications', id, 'queue', identity.me.account.id];
      await screen.findByRole('button', { name: '待審申請 1' });
      expect(client.getQueryData(key)).toHaveLength(1);
      fireEvent.click(await screen.findByRole('button', { name }));
      await screen.findByRole('dialog');
      socket();
      const previous = state.party;
      state.party = as({ is_member: true }, { revision: 2 }, [slot(3, mine(aoi)), guest]);
      emit('party.updated', { party_id: id, revision: 2 });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(await screen.findByRole('button', { name: '離開隊伍' })).toBeTruthy();
      expect(client.getQueryData(key)).toBeUndefined();
      state.party = { ...previous, revision: 3 };
      emit('party.updated', { party_id: id, revision: 3 });
      await screen.findByRole('button', { name: '待審申請 1' });
      expect(screen.queryByRole('dialog')).toBeNull();
      for (const write of [close, kick, leave]) expect(write).not.toHaveBeenCalled();
    },
  );

  it.each(['429', '503', '網路中斷'])(
    '公會房背景重讀遇到%s，仍保有已授權的房間與待審名單',
    async (cause) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      serveMember();
      const guild = {
        id: '01a23ecd-4444-7000-8000-000000000001',
        name: '晨曦',
        my_role: 'LEADER',
        joined_at: '2026-12-18T08:00:00Z',
      };
      server.use(
        http.get(base + '/me/guilds', () =>
          HttpResponse.json({ items: [guild], next_cursor: null }),
        ),
      );
      const { read } = serveParty(
        hosted([slot(5), slot(6)], { scope: 'GUILD', guild_id: guild.id }),
        { queue: [application(berry, 6), application(peach, 5)] },
      );
      const { client } = await openReview();
      await review().findByText('小莓果');
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      read.mockImplementation(() => {
        if (cause === '網路中斷') return HttpResponse.error();
        if (cause === '429') return limited();
        const unavailable = problem(503, 'SYSTEM_SHUTTING_DOWN');
        unavailable.headers.set('Retry-After', '30');
        return unavailable;
      });
      act(() => {
        void client.invalidateQueries({ queryKey: ['party', 'detail', id] });
      });
      await advance(8000);
      expect(client.isFetching()).toBe(0);
      expect(screen.getByText(/無法取得最新內容/)).toBeTruthy();
      expect(review().getByText('小莓果')).toBeTruthy();
      expect(review().getByRole<HTMLButtonElement>('button', { name: '接受小莓果' }).disabled).toBe(
        false,
      );
    },
  );

  it('失去管理資格時立即關閉視窗並移除入口，恢復後不自動開啟', async () => {
    const { state } = serveQueue();
    await openReview();
    socket();
    const { party: before } = state;
    state.party = { ...before, revision: 2, viewer: { ...before.viewer, is_manager: false } };
    emit('party.updated', { party_id: id, revision: 2 });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
    state.party = { ...before, revision: 3 };
    emit('party.updated', { party_id: id, revision: 3 });
    expect(await screen.findByRole('button', { name: '待審申請 2' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('公會待審被拒但詳情仍允許管理，訂閱成功後等手動重讀', async () => {
    serveMember();
    const guild = {
      scope: 'GUILD' as const,
      guild_id: '01a23ecd-4444-7000-8000-000000000001',
      requires_approval: true,
    };
    const { list, read } = serveParty(as({ is_manager: true }, guild), {
      queue: [application(berry, 6)],
    });
    const denied = vi.fn(() => problem(403, 'ACCESS_FORBIDDEN'));
    list.mockImplementation(denied);
    const { client } = await openApp(path);
    await screen.findByRole('button', { name: '重新載入待審申請' });
    const connection = socket();
    const before = read.mock.calls.length;
    await waitFor(() => {
      expect(connection.partyRooms).toContain('party:' + id);
    });
    const frame = connection.sent.find(
      (item) => item.op === 'subscribe' && item.room === 'party:' + id,
    );
    act(() => {
      connection.receive({ op: 'ack', ref: frame?.ref });
    });
    await waitFor(() => {
      expect(read.mock.calls.length).toBeGreaterThan(before);
      expect(client.isFetching()).toBe(0);
    });
    expect(denied).toHaveBeenCalledOnce();
    list.mockImplementation(() =>
      HttpResponse.json({ items: [application(berry, 6)], next_cursor: null }),
    );
    fireEvent.click(button('重新載入待審申請'));
    await screen.findByRole('button', { name: '待審申請 1' });
  });

  it('待審申請讀取失敗時可以重新載入', async () => {
    const { list } = serveQueue();
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '重新載入待審申請' }));
    expect(await screen.findByRole('button', { name: '待審申請 2' })).toBeTruthy();
  });

  it('原本沒有人申請，收到新申請後重讀失敗時可以重新載入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { list, state } = serveParty(hosted([slot(5)]));
    await openApp(path);
    await screen.findByText('（你的角色）');
    socket();
    await advance(100);
    expect(list).toHaveBeenCalledTimes(1);
    const sent = application(berry, 5);
    state.queue = [sent];
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    emit('party.application_created', { party_id: id, application_id: sent.id });
    fireEvent.click(await screen.findByRole('button', { name: '重新載入待審申請' }));
    expect(await screen.findByRole('button', { name: '待審申請 1' })).toBeTruthy();
  });

  it('視窗開著時重讀失敗，不說成沒有待審申請', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { list, state } = serveQueue();
    await openReview();
    socket();
    state.queue = [];
    emit('party.application_cancelled', { party_id: id, application_id: 'a' });
    await review().findByText('目前沒有待審申請。');
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    state.queue = [application(peach, 5)];
    emit('party.application_created', { party_id: id, application_id: 'b' });
    await advance(2000);
    fireEvent.click(await review().findByRole('button', { name: '重新載入待審申請' }));
    expect(review().queryByText('目前沒有待審申請。')).toBeNull();
    await review().findByText('白桃氣泡');
  });

  it('一次讀取 100 筆，處理後補上後面的申請', async () => {
    const { list, state } = serveQueue();
    await openReview();
    expect(list.mock.calls[0]).toEqual(['limit=100']);
    // 第 101 筆要等前面的處理完才讀得到。
    const next = application({ ...peach, id: 'next', name: '小莓果' }, 5);
    state.queue = [...state.queue, next];
    fireEvent.click(review().getByRole('button', { name: '婉拒小莓果' }));
    await waitFor(() => {
      expect(applicants()).toEqual(['白桃氣泡', '小莓果']);
    });
  });

  it('連續收到申請與取消時合併重讀，不重複讀取房間', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { list, read, state } = serveParty(hosted([slot(5)]));
    await openApp(path);
    await screen.findByText('（你的角色）');
    socket();
    await advance(100);
    list.mockClear();
    read.mockClear();
    state.queue = [application(berry, 5)];
    for (let count = 0; count < 10; count += 1) {
      emit('party.application_created', { party_id: id, application_id: 'a' });
      notify('party.application_created', { application_id: 'a' });
      emit('party.application_cancelled', { party_id: id, application_id: 'a' });
      await advance(50);
    }
    expect(list).toHaveBeenCalledTimes(1);
    await advance(2000);
    expect(list).toHaveBeenCalledTimes(2);
    expect(read).not.toHaveBeenCalled();
    expect(button('待審申請 1')).toBeTruthy();
  });

  it('處理一筆後按鈕消失，焦點移到剩下的清單', async () => {
    serveQueue();
    await openReview();
    const reject = review().getByRole('button', { name: '婉拒小莓果' });
    reject.focus();
    fireEvent.click(reject);
    await waitFor(() => {
      expect(applicants()).toEqual(['白桃氣泡']);
    });
    await waitFor(() => {
      expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    });
  });
});

describe('房主移出成員', () => {
  const mori = { ...amane, id: 'mori', name: '森野', level: 152 };
  const seatedMori = () => slot(2, mine(mori));

  it.each([
    ['目前角色是隊長', hoshino],
    ['目前角色不是隊長', aoi],
  ])('角色清單讀取失敗而%s時，不把自己的分身當成其他人', async (_, current) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { list } = serveMember({ current });
    list.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    serveParty(hosted([slot(3, mine(amane)), slot(6)]));
    await openApp(path);
    await screen.findByRole('button', { name: '關閉房間' });
    await waitFor(() => {
      expect(list).toHaveBeenCalled();
    });
    await advance(50);
    expect(screen.queryByRole('button', { name: /^踢出/ })).toBeNull();
    expect(screen.queryByRole('button', { name: '離開隊伍' })).toBeNull();
  });

  it('確認移除分身前詳情失去管理資格，恢復後仍須重選', async () => {
    serveMember();
    const { leave, state } = serveParty(hosted([slot(3, mine(aoi))]));
    const { client } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '移除青嵐' }));
    await screen.findByRole('dialog', { name: '移除分身' });
    const before = state.party;
    state.party = { ...before, revision: 2, viewer: { ...before.viewer, is_manager: false } };
    await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', id] }));
    expect(screen.queryByRole('dialog')).toBeNull();
    state.party = { ...before, revision: 3 };
    await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', id] }));
    await screen.findByRole('button', { name: '移除青嵐' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(leave).not.toHaveBeenCalled();
  });

  it('移除分身等待身分核對時降職，恢復隊長資格也不補送', async () => {
    const { state } = serveMember();
    const guild = '01a23ecd-4444-7000-8000-000000000001';
    const { leave } = serveParty({
      ...hosted([slot(3, mine(aoi))]),
      scope: 'GUILD',
      guild_id: guild,
    });
    const { client } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '移除青嵐' }));
    socket();
    const gate = pendingResponse();
    const check = vi.fn(async () => (await gate.promise).clone());
    server.use(http.get(base + '/me', check));
    const checking = client.refetchQueries({ queryKey: ['identity', 'me'] });
    await waitFor(() => {
      expect(check).toHaveBeenCalled();
    });
    fireEvent.click(dialog('移除分身').getByRole('button', { name: '移除' }));
    await waitFor(() => {
      expect(client.isMutating()).toBeGreaterThan(0);
    });
    emit(
      'guild.member_role_changed',
      { guild_id: guild, account_id: state.me.account.id, role: 'MEMBER' },
      'guild:' + guild,
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    gate.resolve(HttpResponse.json(state.me));
    await checking;
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(leave).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: '移除青嵐' })).toBeTruthy();
  });

  it('移除分身送出後撤權，恢復畫面仍說明後端拒絕', async () => {
    serveMember();
    const { leave, read, state } = serveParty(hosted([slot(3, mine(aoi))]));
    const gate = pendingResponse();
    leave.mockImplementationOnce(() => gate.promise);
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '移除青嵐' }));
    socket();
    fireEvent.click(dialog('移除分身').getByRole('button', { name: '移除' }));
    await waitFor(() => {
      expect(leave).toHaveBeenCalledOnce();
    });
    const detail = pendingResponse();
    read.mockImplementationOnce(() => detail.promise);
    emit('subscription.revoked', { room: 'party:' + id }, 'account:1');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    detail.resolve(HttpResponse.json(state.party));
    await screen.findByRole('button', { name: '移除青嵐' });
    gate.resolve(problem(500, 'SYSTEM_INTERNAL_ERROR'));
    await screen.findByText('伺服器發生錯誤，請稍後再試');
    expect(leave.mock.calls).toEqual([['character_id=' + aoi.id, expect.stringMatching(KEY)]]);
  });

  it('分身刪除後仍在隊，房主可以移除，不當成其他人', async () => {
    serveMember({ items: [hoshino, deleted(aoi)] });
    const { leave } = serveParty(hosted([slot(3, mine(deleted(aoi))), slot(4, mine(amane))]), {
      characters: [hoshino, deleted(aoi)],
    });
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '移除青嵐' }));
    expect(screen.queryByRole('button', { name: '踢出青嵐' })).toBeNull();
    expect(button('踢出雨音')).toBeTruthy();
    fireEvent.click(dialog('移除分身').getByRole('button', { name: '移除' }));
    await waitFor(() => {
      expect(leave.mock.calls[0]?.[0]).toBe('character_id=' + aoi.id);
    });
  });

  it.each([
    ['仍列出', [deleted(hoshino), aoi]],
    ['不再列出', [aoi]],
  ])('隊長的角色刪除後，角色清單%s時，房主都只能關閉房間', async (_, items) => {
    serveMember({ items, current: aoi });
    serveParty(hosted([slot(3, mine(aoi)), slot(4, mine(amane))]));
    await openApp(path);
    await screen.findByRole('button', { name: '踢出雨音' });
    expect(button('移除青嵐')).toBeTruthy();
    expect(button('關閉房間')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '離開隊伍' })).toBeNull();
  });

  it.each([
    ['還在重讀', () => pendingResponse().promise],
    ['重讀失敗', () => problem(400, 'REQUEST_VALIDATION_FAILED')],
  ])('在房間頁刪除分身，角色清單%s時仍可移除，不當成其他人', async (_, reread) => {
    const { list, remove } = serveMember();
    serveParty(hosted([slot(3, mine(aoi)), slot(4, mine(amane))]));
    await openApp(path);
    await screen.findByRole('button', { name: '移除青嵐' });
    fireEvent.click(button(/星野凜/));
    fireEvent.click(await screen.findByRole('button', { name: /^編輯青嵐/ }));
    await waitFor(() => {
      expect(button('刪除角色').disabled).toBe(false);
    });
    fireEvent.click(button('刪除角色'));
    list.mockClear();
    list.mockImplementation(reread);
    fireEvent.click(dialog('刪除青嵐？').getByRole('button', { name: '刪除角色' }));
    await waitFor(() => {
      expect(list).toHaveBeenCalled();
    });
    expect(remove).toHaveBeenCalledOnce();
    expect(seats()[1]).toBe('03青嵐（你的角色）Lv. 178 英雄移除');
    expect(screen.queryByRole('button', { name: '踢出青嵐' })).toBeNull();
    expect(button('踢出雨音')).toBeTruthy();
  });

  it('隊員的角色刪除後仍可離隊', async () => {
    serveMember({ items: [hoshino, deleted(aoi)] });
    serveParty(as({ is_member: true }, {}, [slot(3, mine(deleted(aoi)))]));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    expect(dialog('離開隊伍').getByText('青嵐')).toBeTruthy();
  });

  it('已刪除的角色不能用來加入', async () => {
    serveMember({ items: [hoshino, deleted(aoi)] });
    serveParty(as({ is_visitor: true }, {}, [slot(3, { job_class_ids: [112] }), slot(4)]));
    await openApp(path);
    await screen.findByRole('button', { name: '加入隊伍，第 4 席' });
    expect(screen.queryByRole('button', { name: '加入隊伍，第 3 席' })).toBeNull();
    expect(screen.queryByText(/青嵐/)).toBeNull();
  });

  it('只有房主能踢出其他隊員與移除自己的分身，隊長與保留的席位沒有按鈕', async () => {
    serveMember();
    const { state } = serveParty(
      hosted([
        seatedMori(),
        slot(3, mine(aoi)),
        slot(4, { member: { ...mine(mori).member, character: null, placeholder_label: '朋友' } }),
      ]),
    );
    await openApp(path);
    await screen.findByRole('button', { name: '移除青嵐' });
    expect(seats()).toEqual([
      '01星野凜隊長（你的角色）Lv. 156 主教',
      '02森野Lv. 152 箭神踢出',
      '03青嵐（你的角色）Lv. 178 英雄移除',
      '04朋友',
    ]);
    // 分身改由該列移除，房主底部只有關閉房間。
    expect(screen.queryByRole('button', { name: '離開隊伍' })).toBeNull();
    expect(button('關閉房間')).toBeTruthy();
    socket();
    state.party = as({ is_member: true }, { revision: 2 }, [slot(2, mine(aoi)), seatedMori()]);
    emit('party.updated', { party_id: id, revision: 2 });
    expect(await screen.findByRole('button', { name: '離開隊伍' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /踢出|移除/ })).toBeNull();
  });

  it('踢出隊員前確認對象，取消時不送出，確認後只送出一次', async () => {
    serveMember();
    const target = seatedMori();
    const { kick } = serveParty(hosted([target, slot(5)]));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '踢出森野' }));
    expect(dialog('踢出隊員').getByText('確定要將森野踢出隊伍嗎？')).toBeTruthy();
    expect(dialog('踢出隊員').getByText('第 2 席 · Lv. 152 箭神')).toBeTruthy();
    fireEvent.click(dialog('踢出隊員').getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kick).not.toHaveBeenCalled();
    fireEvent.click(button('踢出森野'));
    fireEvent.click(dialog('踢出隊員').getByRole('button', { name: '踢出' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(kick.mock.calls).toEqual([[target.member?.member_id, expect.stringMatching(KEY)]]);
    expect(seats()[1]).toBe('02開放職業與等級不限加入隊伍調整條件');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: '隊伍房間' }));
  });

  it('失敗原因與確認句依序顯示在角色上方', async () => {
    serveMember();
    const { kick } = serveParty(hosted([seatedMori(), slot(5)]));
    kick.mockImplementationOnce(() => problem(409, 'PARTY_CONCURRENT_CHANGE'));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '踢出森野' }));
    expect(screen.getByRole('dialog').textContent).toMatch(/確定要將森野踢出隊伍嗎？.*第 2 席/);
    fireEvent.click(dialog('踢出隊員').getByRole('button', { name: '踢出' }));
    await dialog('踢出隊員').findByRole('alert');
    expect(screen.getByRole('dialog').textContent).toMatch(
      /房間剛有變動，請再試一次。.*確定要將森野踢出隊伍嗎？.*第 2 席/,
    );
  });

  it('移除分身只讓該角色離隊', async () => {
    serveMember({ items: [hoshino, aoi, amane] });
    const { leave, kick } = serveParty(hosted([slot(3, mine(aoi)), slot(4, mine(amane))]), {
      characters: [hoshino, aoi, amane],
    });
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '移除雨音' }));
    expect(dialog('移除分身').getByText('確定要移除這個角色嗎？')).toBeTruthy();
    expect(dialog('移除分身').getByText('第 4 席 · Lv. 45 箭神')).toBeTruthy();
    fireEvent.click(dialog('移除分身').getByRole('button', { name: '移除' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(leave.mock.calls[0]?.[0]).toBe('character_id=' + amane.id);
    expect(leave).toHaveBeenCalledTimes(1);
    expect(kick).not.toHaveBeenCalled();
    expect(seats()[1]).toContain('青嵐');
    expect(seats()[2]).toContain('開放');
  });

  it('確認前對方已經離隊時關閉視窗，在房間說明並更新席位', async () => {
    serveMember();
    const { kick, state } = serveParty(hosted([seatedMori()]));
    kick.mockImplementationOnce(() => {
      state.party = hosted([slot(2, mine(berry))]);
      return problem(404, 'PARTY_MEMBER_NOT_FOUND');
    });
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '踢出森野' }));
    fireEvent.click(dialog('踢出隊員').getByRole('button', { name: '踢出' }));
    expect((await screen.findByRole('alert')).textContent).toBe('森野已經不在隊伍中。');
    expect(screen.queryByRole('dialog')).toBeNull();
    // 換上來的人留在隊伍。
    expect(await screen.findByRole('button', { name: '踢出小莓果' })).toBeTruthy();
    expect(kick).toHaveBeenCalledTimes(1);
  });

  it('連線中斷時留在視窗說明原因，重送沿用冪等鍵', async () => {
    serveMember();
    const { kick } = serveParty(hosted([seatedMori()]));
    kick.mockImplementationOnce(() => HttpResponse.error());
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '踢出森野' }));
    fireEvent.click(dialog('踢出隊員').getByRole('button', { name: '踢出' }));
    expect((await dialog('踢出隊員').findByRole('alert')).textContent).toBe(
      '無法連線到伺服器，請確認網路後再試',
    );
    fireEvent.click(dialog('踢出隊員').getByRole('button', { name: '踢出' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(kick.mock.calls[1]).toEqual(kick.mock.calls[0]);
  });
});

describe('取消申請', () => {
  const applied = (character: typeof hoshino, order: number) => ({
    id: 'app-' + character.name,
    party_id: id,
    character_id: character.id,
    preferred_slot_id: slotId(order),
    status: 'PENDING' as const,
  });

  function serveApplied(...applications: ReturnType<typeof applied>[]) {
    serveMember();
    const served = serveParty(as({ has_pending_application: true }, { requires_approval: true }), {
      characters: [hoshino, aoi],
    });
    served.state.applications = applications;
    return served;
  }

  function confirm() {
    fireEvent.click(dialog('取消加入申請').getByRole('button', { name: '取消申請' }));
  }

  it('確認後收回申請並恢復看房，按返回不送出', async () => {
    const { withdraw } = serveApplied(applied(hoshino, 5));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '取消申請，第 5 席' }));
    expect(dialog('取消加入申請').getByText('確定要收回這筆申請嗎？')).toBeTruthy();
    expect(dialog('取消加入申請').getByText('第 5 席 · Lv. 156 主教')).toBeTruthy();
    fireEvent.click(dialog('取消加入申請').getByRole('button', { name: '返回' }));
    expect(withdraw).not.toHaveBeenCalled();
    fireEvent.click(button('取消申請，第 5 席'));
    confirm();
    expect(await screen.findByText('看房中')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(withdraw.mock.calls).toEqual([['app-星野凜', expect.stringMatching(KEY)]]);
    expect(await screen.findByRole('button', { name: '加入申請，第 5 席' })).toBeTruthy();
  });

  it('同一席有多個角色申請時選擇要收回哪一筆', async () => {
    const { withdraw } = serveApplied(applied(hoshino, 5), applied(aoi, 5));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '取消申請，第 5 席' }));
    fireEvent.click(await dialog('取消加入申請').findByRole('radio', { name: /青嵐/ }));
    confirm();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(withdraw.mock.calls[0]?.[0]).toBe('app-青嵐');
    expect(screen.getByText('待審核')).toBeTruthy();
  });

  it('隊長剛好已經接受時顯示已入隊，不當成取消成功', async () => {
    const { withdraw, state } = serveApplied(applied(hoshino, 5));
    withdraw.mockImplementationOnce(() => {
      state.applications = [];
      state.party = as({ is_member: true }, { requires_approval: true }, [slot(5, mine(hoshino))]);
      return problem(409, 'PARTY_APPLICATION_NOT_PENDING');
    });
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '取消申請，第 5 席' }));
    confirm();
    expect((await screen.findByRole('alert')).textContent).toBe('這筆申請已經處理過。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('已入隊')).toBeTruthy();
  });

  it('視窗開著時申請被婉拒，確認後保留婉拒的說明', async () => {
    const { withdraw } = serveApplied(applied(hoshino, 5));
    withdraw.mockImplementationOnce(() => problem(409, 'PARTY_APPLICATION_NOT_PENDING'));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '取消申請，第 5 席' }));
    socket();
    notify('party.application_rejected', { application_id: 'app-星野凜' });
    confirm();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByRole('alert').textContent).toBe('你的申請未通過。');
  });

  it('角色清單讀取失敗時仍可收回', async () => {
    const { withdraw } = serveApplied(applied(aoi, 5));
    const { list } = serveMember();
    list.mockImplementation(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '取消申請，第 5 席' }));
    confirm();
    expect(await screen.findByText('看房中')).toBeTruthy();
    expect(withdraw.mock.calls[0]?.[0]).toBe('app-青嵐');
  });
});

describe('處理結果的說明', () => {
  const waiting = () => as({ has_pending_application: true }, { requires_approval: true });
  const outside = () => as({}, { requires_approval: true });

  async function openWaiting(after = outside()) {
    serveMember();
    const served = serveParty(waiting(), { characters: [hoshino] });
    const app = await openApp(path);
    await screen.findByText('待審核');
    socket();
    served.state.party = after;
    return { ...served, ...app };
  }

  it.each([
    ['party.application_rejected', {}, '你的申請未通過。'],
    [
      'party.application_auto_cancelled',
      { reason: 'NO_COMPATIBLE_SLOT' },
      '已沒有適合的空位，你的申請已取消。',
    ],
    [
      'party.application_auto_cancelled',
      { reason: 'ACCEPTED_ELSEWHERE' },
      '你已加入其他即時隊伍，申請已取消。',
    ],
    [
      'party.application_auto_cancelled',
      { reason: 'SETTINGS_CHANGED' },
      '房間設定已變更，你的申請已取消。',
    ],
    ['party.application_auto_cancelled', { reason: 'NEW_REASON' }, '你的申請已取消。'],
  ])('收到 %s %o 時在房間頁說明', async (type, data, text) => {
    await openWaiting();
    notify(type, { application_id: 'a', ...data });
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    await shown('隊伍詳情');
    expect(screen.queryByText('待審核')).toBeNull();
    // 之後的操作成功就不再顯示。
    fireEvent.click(button('進入房間'));
    await shown('隊伍房間');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('申請被接受，或其他房間的通知不顯示說明', async () => {
    await openWaiting(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    notify('party.application_rejected', { party_id: 'other' });
    notify('party.application_accepted', { application_id: 'a' });
    expect(await screen.findByText('已入隊')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['party.member_kicked', { character_id: hoshino.id }, '星野凜已被踢出這支隊伍。'],
    [
      'party.member_removed',
      { character_ids: [hoshino.id, aoi.id], reason: 'REMOVED_BY_EDIT' },
      '星野凜、青嵐已被移出這支隊伍。',
    ],
    ['party.member_kicked', { character_id: 'unknown' }, '你已被踢出這支隊伍。'],
  ])('收到 %s %o 時說明是哪個角色', async (type, data, text) => {
    serveMember();
    const { state } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    await openApp(path);
    await screen.findByText('（你的角色）');
    socket();
    state.party = party(2);
    notify(type, data);
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    await shown('隊伍詳情');
  });

  describe('看不到房間', () => {
    async function openMember(viewer: Partial<Party['viewer']> = {}) {
      serveMember();
      const served = serveParty(
        as({ is_member: true, ...viewer }, {}, [slot(5, mine(hoshino)), slot(6)]),
        { characters: [hoshino] },
      );
      const app = await openApp(path);
      await screen.findByText('（你的角色）');
      socket();
      return { ...served, ...app };
    }
    const revoke = () => {
      emit('subscription.revoked', { rooms: ['party:' + id] }, 'account:1');
    };

    it('撤銷後重讀期間收到踢出通知，核對公開詳情後仍說明原因', async () => {
      const { read } = await openMember();
      const gate = pendingResponse();
      read.mockImplementation(() => gate.promise);
      revoke();
      await waitFor(() => {
        expect(screen.queryByText('（你的角色）')).toBeNull();
      });
      notify('party.member_kicked', { character_id: hoshino.id });
      expect(screen.queryByText('（你的角色）')).toBeNull();
      gate.resolve(HttpResponse.json(party(2)));
      await shown('隊伍詳情');
      expect(screen.getByRole('alert').textContent).toBe('星野凜已被踢出這支隊伍。');
    });

    it.each([
      ['密碼房', 403, 'PARTY_PASSWORD_REQUIRED'],
      ['隱藏的房間', 404, 'PARTY_NOT_FOUND'],
    ] as const)(
      '從%s被踢出時回到大廳說明，不要求密碼，也不必等到踢出通知',
      async (_, status, code) => {
        const { read, router } = await openMember();
        read.mockImplementation(() => problem(status, code));
        revoke();
        expect(await screen.findByText('你已被移出這支隊伍。')).toBeTruthy();
        expect(router.state.location.pathname).toBe('/');
        expect(screen.queryByRole('dialog')).toBeNull();
      },
    );

    it('自己離隊而密碼已經改變時，照常要求密碼', async () => {
      const { read } = await openMember();
      fireEvent.click(button('離開隊伍'));
      read.mockImplementation(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
      fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
      await screen.findByRole('dialog', { name: '請輸入房間密碼' });
      expect(screen.queryByText('你已被移出這支隊伍。')).toBeNull();
    });

    it('離隊失敗後才被踢出，仍說明被移出', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { leave, read } = await openMember();
      leave.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
      fireEvent.click(button('離開隊伍'));
      fireEvent.click(dialog('離開隊伍').getByRole('button', { name: '離開隊伍' }));
      await dialog('離開隊伍').findByRole('alert');
      await advance(100);
      expect(read).toHaveBeenCalledTimes(2);
      read.mockImplementation(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
      revoke();
      expect(await screen.findByText('你已被移出這支隊伍。')).toBeTruthy();
    });

    it('隊長看不到房間時是房間已關閉，不是被移出', async () => {
      const { read } = await openMember({ is_manager: true });
      read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
      revoke();
      expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
    });

    it('已關閉的房間過期後，不說成被移出', async () => {
      const { read, state } = await openMember();
      state.party = { ...state.party, status: 'CLOSED', revision: 2 };
      emit('party.closed', { party_id: id, revision: 2 });
      await screen.findByRole('heading', { name: '隊伍已關閉' });
      read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
      revoke();
      expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
    });
  });

  it('被踢出後仍看得到房間，之後加上密碼時照常要求密碼', async () => {
    serveMember();
    const { read, state } = serveParty(as({ is_member: true }, {}, [slot(5, mine(hoshino))]));
    await openApp(path);
    await screen.findByText('（你的角色）');
    socket();
    state.party = party(2);
    notify('party.member_kicked', { character_id: hoshino.id });
    await shown('隊伍詳情');
    read.mockImplementation(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    emit('parties.changed', { party_id: id, revision: 5 }, 'parties:public');
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    expect(screen.queryByText('你已被移出這支隊伍。')).toBeNull();
  });

  it('送出申請時已有角色在其他即時隊伍，說明原因並留在原本的狀態', async () => {
    serveMember();
    const { apply } = serveParty(as({ is_visitor: true }, { requires_approval: true }), {
      characters: [hoshino],
    });
    apply.mockImplementationOnce(() =>
      HttpResponse.json({ id: 'a', status: 'CANCELLED' }, { status: 201 }),
    );
    await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 5 席' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      '你已有角色在其他即時隊伍，請先離開那支隊伍。',
    );
    expect(screen.queryByText('申請已送出')).toBeNull();
    expect(screen.getByText('看房中')).toBeTruthy();
  });
});
