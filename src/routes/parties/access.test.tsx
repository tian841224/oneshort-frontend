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
  idleNotice,
  jobs,
  maps,
  party,
  raidTargets,
  room,
  seated,
  serveParty,
  slot,
  vacancy,
} from '../../features/party/fixtures';
import { advance, button, dialog, openApp } from '../../mocks/app';
import {
  as,
  emit,
  id,
  mine,
  type Party,
  path,
  setUpPartyPage,
  shown,
  socket,
} from '../../mocks/party-page';
import { publicRooms, server } from '../../mocks/server';

const { hoshino, aoi, amane } = roles;
const berry = { ...amane, id: 'berry', name: '小莓果', job_class_id: 232, level: 145 };
const mori = { ...amane, id: 'mori', name: '森野', level: 152 };
const guildId = '01a23ecd-4444-7000-8000-000000000001';
const seat = slot(5, mine(hoshino));
const place = 'party:' + id;

setUpPartyPage();

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  server.use(
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: jobs, next_cursor: null }),
    ),
    http.get(base + '/catalog/raid-targets', () =>
      HttpResponse.json({ items: raidTargets, next_cursor: null }),
    ),
    http.get(base + '/catalog/maps', () => HttpResponse.json({ items: maps, next_cursor: null })),
  );
});

/** 只給成員與管理者的公會房間，本人以幹部身分管理。 */
function guildRoom(viewer: Partial<Party['viewer']>, overrides: Partial<Party> = {}) {
  return as(
    { is_manager: true, ...viewer },
    { scope: 'GUILD', guild_id: guildId, channel: '16', note: '集合地點', ...overrides },
    [viewer.is_member ? seat : slot(5), slot(6, mine(mori))],
  );
}

/** 開啟本人管理的公會房間，隊聊清單另有一支不受影響的隊伍。 */
async function openManaged(
  initial: Party,
  queue = [application(berry, 5)],
  /** 會籍清單的第一次回覆。 */
  guilds?: () => Promise<Response>,
) {
  const { state: identity } = serveMember();
  const membership = {
    id: guildId,
    name: '晨曦',
    join_mode: 'APPROVAL',
    my_role: 'OFFICER',
    joined_at: '2026-12-18T08:00:00Z',
  };
  const joined = [
    ...(initial.viewer.is_member
      ? [room(2, '會內炎魔房', { scope: 'GUILD', guild_id: guildId })]
      : []),
    room(3, '別隊龍王團'),
  ];
  server.use(
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({ items: [membership], next_cursor: null }),
    ),
    ...(guilds ? [http.get(base + '/me/guilds', guilds, { once: true })] : []),
    http.get(base + '/parties', ({ request }) =>
      new URL(request.url).searchParams.has('mine')
        ? HttpResponse.json({ items: joined, next_cursor: null })
        : undefined,
    ),
  );
  const served = serveParty(initial, { queue });
  const app = await openApp(path);
  await screen.findByRole('button', { name: '關閉房間' });
  socket();
  await screen.findByRole('button', { name: /別隊龍王團/ });
  if (!guilds) await settled(app.client);
  /** 職務變動時，後端送到公會與帳號的訂閱，各一則。 */
  function change(role: 'OFFICER' | 'MEMBER', place = 'guild:' + guildId) {
    membership.my_role = role;
    const data = { guild_id: guildId, account_id: identity.me.account.id, role };
    emit('guild.member_role_changed', data, place);
  }
  /** 降職時另外撤銷幹部房的訂閱。 */
  function revokeOfficers() {
    membership.my_role = 'MEMBER';
    emit('subscription.revoked', { room: 'guild:' + guildId + ':officers' }, 'account:1');
  }
  function demote() {
    change('MEMBER');
  }
  return { ...served, ...app, identity, membership, change, revokeOfficers, demote };
}

type Client = Awaited<ReturnType<typeof openApp>>['client'];
async function settled(client: Client) {
  await advance(300);
  await waitFor(() => {
    expect(client.isFetching() + client.isMutating()).toBe(0);
  });
}

const main = () => screen.getByRole('main').textContent;
const alerts = () =>
  within(screen.getByRole('main'))
    .queryAllByRole('alert')
    .map(({ textContent }) => textContent);
/** 桌機右欄可以切換的聊天室。 */
const chats = () =>
  within(screen.getByRole('list', { name: '聊天室' }))
    .getAllByRole('button')
    .map(({ textContent }) => textContent);

function confirm(name: string) {
  fireEvent.click(dialog(name).getByRole('button', { name }));
}
function revoke() {
  emit('subscription.revoked', { room: place }, 'account:1');
}

type Send = (...args: unknown[]) => Response | Promise<Response>;
/** 管理房間的操作。open 是開啟視窗的按鈕，沒有 submit 時按下就送出。 */
const operations = {
  踢出: { write: 'kick', open: '踢出森野', submit: '踢出' },
  接受申請: { write: 'review', open: '待審申請 1', submit: '接受小莓果' },
  婉拒申請: { write: 'review', open: '待審申請 1', submit: '婉拒小莓果' },
  編輯房間: { write: 'edit', open: '編輯房間', submit: '儲存', field: '房間名稱' },
  調整條件: { write: 'editSlot', open: '調整條件，第 7 席', submit: '儲存', field: '空位備註' },
  調整空位: { write: 'replace', open: '調整空位', submit: '儲存', press: '刪除，第 4 席' },
  隱藏房間: { write: 'edit', open: '隱藏房間' },
  關閉房間: { write: 'close', open: '關閉房間', submit: '關閉房間' },
} as const;
type Name = keyof typeof operations;

/** 本人管理，另有隊員、待審申請與空位，可以執行所有的操作。 */
function busyRoom() {
  const managed = guildRoom({ is_member: true }, { requires_approval: true });
  return { ...managed, slots: [...managed.slots, slot(7)] };
}
async function submit(name: Name) {
  const operation = operations[name];
  fireEvent.click(await screen.findByRole('button', { name: operation.open }));
  if (!('submit' in operation)) return;
  const scope = within(await screen.findByRole('dialog'));
  if ('field' in operation)
    fireEvent.change(await scope.findByLabelText(operation.field), { target: { value: '改過' } });
  if ('press' in operation) fireEvent.click(scope.getByRole('button', { name: operation.press }));
  fireEvent.click(scope.getByRole('button', { name: operation.submit }));
}
/** 操作送出的請求。 */
function sending(page: Awaited<ReturnType<typeof openManaged>>, name: Name) {
  return page[operations[name].write] as unknown as Mock<Send>;
}

describe('操作遭拒且重讀受限', () => {
  const names = Object.keys(operations) as Name[];
  const reasons = {
    403: { code: 'ACCESS_FORBIDDEN', text: '你沒有權限執行這個操作', closing: '你已不是房主。' },
    404: {
      code: 'PARTY_NOT_FOUND',
      text: '這間房已關閉或不再公開。',
      closing: '無法確認房間是否已關閉，請稍後再試。',
    },
  } as const;

  it.each(names.flatMap((name) => [[name, 403] as const, [name, 404] as const]))(
    '%s收到 %i 時收起房間與待審名單並說明結果，期滿補讀一次',
    async (name, status) => {
      const page = await openManaged(busyRoom());
      const { read, list, state } = page;
      const send = sending(page, name);
      const { code, text, closing } = reasons[status];
      send.mockImplementationOnce(() => {
        read.mockClear();
        read.mockImplementationOnce(() => limited());
        list.mockImplementation(() => limited());
        state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
        return problem(status, code);
      });
      expect(main()).toContain('16 頻');
      await submit(name);
      await screen.findByRole('button', { name: /秒後可重試/ });
      expect(main()).not.toContain('16 頻');
      expect(main()).not.toContain('集合地點');
      expect(screen.queryByText('小莓果')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
      const shownReasons = [name === '關閉房間' ? closing : text, '操作太頻繁，請稍後再試'];
      await waitFor(() => {
        expect(alerts()).toEqual(shownReasons);
      });
      expect(read).toHaveBeenCalledOnce();

      await advance(31_000);
      await shown('隊伍房間');
      expect(read).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenCalledOnce();
      expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    },
  );
});

describe('失去資格時先收起整間房', () => {
  const lose = {
    降職: ({ demote }) => {
      demote();
    },
    待審清單遭拒: ({ list, client }) => {
      list.mockImplementation(() => problem(403, 'ACCESS_FORBIDDEN'));
      return act(() => client.invalidateQueries({ queryKey: ['party', 'applications', id] }));
    },
    關房遭拒: ({ close }) => {
      close.mockImplementationOnce(() => problem(403, 'ACCESS_FORBIDDEN'));
      fireEvent.click(button('關閉房間'));
      confirm('關閉房間');
    },
  } satisfies Record<
    string,
    (page: Awaited<ReturnType<typeof openManaged>>) => void | Promise<void>
  >;

  it.each([
    ['降職', '在隊'],
    ['降職', '不在隊'],
    ['待審清單遭拒', '在隊'],
    ['待審清單遭拒', '不在隊'],
    ['關房遭拒', '在隊'],
    ['關房遭拒', '不在隊'],
  ] as const)(
    '%s且%s的幹部重讀受限時顯示倒數，期滿補讀一次後照後端的回覆顯示',
    async (cause, membership) => {
      const joined = membership === '在隊';
      const page = await openManaged(guildRoom({ is_member: joined }, { requires_approval: true }));
      const { read, state } = page;
      expect(main()).toContain('16 頻');
      const rooms = chats();
      expect(rooms).toEqual(['大廳聊天', ...(joined ? ['會內炎魔房'] : []), '別隊龍王團', '晨曦']);
      const before = state.party;
      state.party = {
        ...before,
        channel: joined ? '16' : null,
        viewer: as({ is_member: joined }).viewer,
      };
      read.mockClear();
      read.mockImplementationOnce(() => limited());
      await lose[cause](page);
      const retry = await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ });
      expect(retry.disabled).toBe(true);
      expect(main()).not.toContain('16 頻');
      expect(main()).not.toContain('集合地點');
      expect(screen.queryByText('小莓果')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(button('回到大廳')).toBeTruthy();
      const reasons = ['操作太頻繁，請稍後再試'];
      if (cause === '關房遭拒') reasons.unshift('你已不是房主。');
      expect(alerts()).toEqual(reasons);
      expect(read).toHaveBeenCalledOnce();
      // 隊聊和其他隊伍不跟著收起。
      expect(chats()).toEqual(rooms);

      await advance(31_000);
      await shown(joined ? '隊伍房間' : '隊伍詳情');
      expect(read).toHaveBeenCalledTimes(2);
      expect(main()).toContain('集合地點');
      expect(main().includes('16 頻')).toBe(joined);
      expect(screen.queryByRole('button', { name: '離開隊伍' }) !== null).toBe(joined);
      for (const name of ['編輯房間', '關閉房間', /待審申請/])
        expect(screen.queryByRole('button', { name })).toBeNull();
      expect(chats()).toEqual(rooms);
    },
  );

  it.each([
    ['IDENTITY_ACCOUNT_BANNED', '這個帳號已遭封禁。'],
    ['ACCESS_MEMBER_REQUIRED', '這個功能需要會員身分'],
  ] as const)('重讀房間收到 %s 時收起房間並說明原因，可以重新載入', async (code, reason) => {
    const { read, client } = await openManaged(busyRoom());
    expect(main()).toContain('16 頻');
    read.mockImplementationOnce(() => problem(403, code));
    await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', id] }));
    await waitFor(() => {
      expect(alerts()).toEqual([reason]);
    });
    expect(main()).not.toContain('16 頻');
    expect(main()).not.toContain('集合地點');
    expect(screen.queryByRole('button', { name: '編輯房間' })).toBeNull();
    expect(screen.queryByRole('button', { name: /待審申請/ })).toBeNull();
    fireEvent.click(button('重新載入'));
    await shown('隊伍房間');
    expect(main()).toContain('16 頻');
  });

  it('踢人時登入已失效，立即收起房間並要求重新登入', async () => {
    const page = await openManaged(busyRoom());
    const signedOut = () => problem(401, 'ACCESS_SESSION_REQUIRED');
    const visible = vi.fn();
    page.kick.mockImplementationOnce(() => {
      server.use(http.get(base + '/me', signedOut));
      page.read.mockImplementation(signedOut);
      return signedOut();
    });
    await submit('踢出');
    await waitFor(() => {
      expect(page.kick).toHaveBeenCalledOnce();
      expect(main()).not.toContain('16 頻');
    });
    page.client.getQueryCache().subscribe(() => {
      if (page.client.getQueryData(['party', 'detail', id, page.identity.me.account.id])) visible();
    });
    await screen.findByText('登入狀態已過期，請重新登入。');
    await advance(5000);
    expect(main()).not.toContain('集合地點');
    expect(screen.queryByRole('dialog', { name: '踢出隊員' })).toBeNull();
    expect(visible).not.toHaveBeenCalled();
  });

  it('重讀後仍有管理權而待審清單又回 403 時，等使用者手動重試', async () => {
    const { read, list, client } = await openManaged(guildRoom({}, { requires_approval: true }));
    list.mockClear();
    list.mockImplementation(() => problem(403, 'ACCESS_FORBIDDEN'));
    read.mockClear();
    await act(() => client.invalidateQueries({ queryKey: ['party', 'applications', id] }));
    await screen.findByRole('button', { name: '重新載入待審申請' });
    await advance(5000);
    await settled(client);
    expect(list).toHaveBeenCalledOnce();
    const reads = read.mock.calls.length;
    fireEvent.click(button('重新載入待審申請'));
    await settled(client);
    await screen.findByRole('button', { name: '重新載入待審申請' });
    await advance(5000);
    expect(list).toHaveBeenCalledTimes(2);
    expect(read.mock.calls.length - reads).toBeLessThanOrEqual(2);
  });

  it('詳情本來就沒有管理權時，降職不收起房間也不重讀', async () => {
    const { read, client, demote, state } = await openManaged(guildRoom({ is_member: true }));
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    await act(() => client.invalidateQueries({ queryKey: ['party', 'detail', id] }));
    await settled(client);
    read.mockClear();
    demote();
    expect(main()).toContain('集合地點');
    await settled(client);
    expect(read).not.toHaveBeenCalled();
    expect(button('離開隊伍')).toBeTruthy();
  });

  it('收起後補讀又受限時顯示新的倒數，不再自動重試', async () => {
    const { read, demote, state } = await openManaged(guildRoom({ is_member: true }));
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    read.mockClear();
    read
      .mockImplementationOnce(() => limited())
      .mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 60));
    demote();
    await screen.findByRole('button', { name: /秒後可重試/ });
    await advance(31_000);
    expect(button(/(60|59|58) 秒後可重試/).disabled).toBe(true);
    await advance(120_000);
    expect(read).toHaveBeenCalledTimes(2);
    fireEvent.click(button('重新載入'));
    await shown('隊伍房間');
  });

  it('隊聊輸入中房間重新顯示，焦點仍留在輸入框', async () => {
    const { demote, state } = await openManaged(guildRoom({ is_member: true }));
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    const input = await screen.findByRole('textbox', { name: /訊息/ });
    act(() => {
      input.focus();
    });
    demote();
    await screen.findByRole('button', { name: '離開隊伍' });
    expect(document.activeElement).toBe(input);
  });

  const scopes = ['只讓一個角色離隊', '全部角色', '另一個角色先被移出'] as const;
  it.each(
    ['離隊成功', '角色早已不在隊'].flatMap((result) =>
      scopes.map((scope) => [result, scope] as const),
    ),
  )('%s且重讀受限（%s）時，先收起房間與隊聊，期滿照後端的回覆恢復', async (result, scope) => {
    serveMember();
    const joined = [room(2, '會內炎魔房'), room(3, '別隊龍王團')];
    const mineRead = vi.fn(() => HttpResponse.json({ items: joined, next_cursor: null }));
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine') ? mineRead() : undefined,
      ),
    );
    const { read, leave, state } = serveParty(
      as({ is_member: true }, { channel: '16', note: '集合地點' }, [seat, slot(6, mine(aoi))]),
      { characters: [hoshino, aoi] },
    );
    const { client } = await openApp(path);
    socket();
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    await settled(client);
    const option = scope === '全部角色' ? /全部角色/ : /青嵐/;
    fireEvent.click(dialog('離開隊伍').getByRole('radio', { name: option }));
    // 視窗開著時另一個角色先被移出，視窗仍是開啟當時的角色。
    if (scope === '另一個角色先被移出') {
      state.party = { ...state.party, revision: 2, slots: [slot(5), slot(6, mine(aoi))] };
      emit('party.member_left', { party_id: id, revision: 2 });
      await settled(client);
      dialog('離開隊伍').getByRole('radio', { name: /星野凜/ });
    }
    read.mockClear();
    mineRead.mockClear();
    read.mockImplementationOnce(() => limited());
    mineRead.mockImplementationOnce(() => limited());
    const remains = scope === '只讓一個角色離隊';
    leave.mockImplementationOnce(() => {
      state.party = {
        ...state.party,
        revision: 3,
        ...(!remains && { channel: null, note: '', viewer: as({}).viewer }),
        slots: [remains ? seat : slot(5), slot(6)],
      };
      if (!remains) joined.shift();
      return result === '離隊成功'
        ? new HttpResponse(null, { status: 204 })
        : problem(404, 'PARTY_MEMBER_NOT_FOUND');
    });
    confirm('離開隊伍');
    await screen.findByRole('button', { name: /秒後可重試/ });
    await settled(client);
    expect(leave).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(main()).not.toContain('集合地點');
    expect(main()).not.toContain('16 頻');
    expect(chats()).toEqual(['大廳聊天', '別隊龍王團']);

    await advance(31_000);
    await shown(remains ? '隊伍房間' : '隊伍詳情');
    await settled(client);
    expect(main().includes('集合地點')).toBe(remains);
    expect(chats()).toEqual(['大廳聊天', ...(remains ? ['會內炎魔房'] : []), '別隊龍王團']);
  });

  it('讀不到角色清單時離隊，同樣先收起房間與隊聊', async () => {
    serveMember();
    server.use(
      http.get(base + '/me/characters', () => problem(400, 'REQUEST_VALIDATION_FAILED')),
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine')
          ? HttpResponse.json({ items: [room(2, '會內炎魔房')], next_cursor: null })
          : undefined,
      ),
    );
    const { read, leave } = serveParty(as({ is_member: true }, { note: '集合地點' }, [seat]), {
      characters: [hoshino],
    });
    const { client } = await openApp(path);
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    await settled(client);
    expect(chats()).toEqual(['大廳聊天', '會內炎魔房']);
    read.mockImplementation(() => limited());
    server.use(
      http.get(base + '/parties', ({ request }) =>
        new URL(request.url).searchParams.has('mine') ? limited() : undefined,
      ),
    );
    confirm('離開隊伍');
    await waitFor(() => {
      expect(leave).toHaveBeenCalledOnce();
    });
    await settled(client);
    expect(main()).not.toContain('集合地點');
    expect(chats()).toEqual(['大廳聊天']);
  });
});

describe('關房後的核對受限', () => {
  it.each(['恢復', '又受限'])('期滿自動重讀房間一次，補讀%s', async (result) => {
    const { close, read, client, router } = await openManaged(guildRoom({ is_member: true }), []);
    read.mockClear();
    close.mockImplementationOnce(() => {
      read.mockImplementationOnce(() => limited());
      if (result === '又受限') read.mockImplementationOnce(() => limited());
      return problem(404, 'PARTY_NOT_FOUND');
    });
    fireEvent.click(button('關閉房間'));
    confirm('關閉房間');
    await screen.findByRole('button', { name: /秒後可重試/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(alerts()).toEqual(['無法確認房間是否已關閉，請稍後再試。', '操作太頻繁，請稍後再試']);
    await settled(client);
    expect(read).toHaveBeenCalledOnce();
    await advance(31_000);
    await settled(client);
    expect(read).toHaveBeenCalledTimes(2);
    expect(router.state.location.pathname).toBe(path);
    await advance(120_000);
    expect(read).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: '關閉房間' }) !== null).toBe(result === '恢復');
    expect(alerts()[0]).toBe('無法確認房間是否已關閉，請稍後再試。');
  });
});

describe('已送出的操作照後端的結果處理', () => {
  /** 送出申請後，後端撤銷原本的看房身分。order 是撤銷通知相對於詳情重讀的先後。 */
  function serveVisitor(status: 'PENDING' | 'CANCELLED', order: '重讀期間' | '沒有') {
    serveMember();
    server.use(
      publicRooms(() =>
        HttpResponse.json({
          items: [room(2, party(2).title, { requires_approval: true }, [vacancy(5), vacancy(6)])],
          next_cursor: null,
        }),
      ),
    );
    const served = serveParty(as({ is_visitor: true }, { requires_approval: true }), {
      characters: [hoshino],
    });
    const apply = served.apply.getMockImplementation();
    served.apply.mockImplementationOnce(async (body, key) => {
      const accepted = await apply?.(body, key);
      if (status === 'CANCELLED') {
        served.state.applications = [];
        served.state.party = { ...served.state.party, viewer: as({}).viewer };
      }
      if (order === '重讀期間')
        served.read.mockImplementationOnce(async () => {
          revoke();
          await new Promise((resolve) => setTimeout(resolve, 50));
          return HttpResponse.json(served.state.party);
        });
      return status === 'PENDING' && accepted
        ? accepted
        : HttpResponse.json({ id: 'a', status }, { status: 201 });
    });
    return served;
  }

  it.each(['沒有', '重讀期間'] as const)(
    '從大廳申請成為待審，%s收到看房撤銷也進入房間頁',
    async (order) => {
      const { apply } = serveVisitor('PENDING', order);
      const { router } = await openApp('/');
      socket();
      fireEvent.pointerEnter(await screen.findByRole('button', { name: /菇菇練等/ }), {
        pointerType: 'mouse',
      });
      const preview = within(screen.getByRole('region', { name: '隊伍詳情' }));
      fireEvent.click(await preview.findByRole('button', { name: '加入申請，第 6 席' }));
      expect(await screen.findByText('待審核')).toBeTruthy();
      expect(router.state.location.pathname).toBe(path);
      expect(await screen.findByRole('button', { name: '取消申請，第 6 席' })).toBeTruthy();
      expect(apply).toHaveBeenCalledOnce();
    },
  );

  it.each(['沒有', '重讀期間'] as const)(
    '在房間頁申請卻被取消，%s收到看房撤銷也說明原因',
    async (order) => {
      const { apply } = serveVisitor('CANCELLED', order);
      const { client } = await openApp(path);
      socket();
      fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 6 席' }));
      await screen.findByText('你已有角色在其他即時隊伍，請先離開那支隊伍。');
      await settled(client);
      expect(alerts()).toEqual(['你已有角色在其他即時隊伍，請先離開那支隊伍。']);
      expect(screen.getByRole('heading', { name: '隊伍詳情' })).toBeTruthy();
      expect(apply).toHaveBeenCalledOnce();
    },
  );

  it('詳情已是待審後才收到看房撤銷，不再收起房間與本人的申請', async () => {
    const { read } = serveVisitor('PENDING', '沒有');
    const { client } = await openApp(path);
    socket();
    fireEvent.click(await screen.findByRole('button', { name: '加入申請，第 6 席' }));
    await screen.findByRole('button', { name: '取消申請，第 6 席' });
    await settled(client);
    const gate = pendingResponse();
    read.mockImplementation(() => gate.promise);
    revoke();
    await advance(300);
    expect(screen.getByText('待審核')).toBeTruthy();
    expect(button('取消申請，第 6 席')).toBeTruthy();
    gate.resolve(limited());
    await settled(client);
    expect(button('取消申請，第 6 席')).toBeTruthy();
  });

  const refused = () => problem(403, 'ACCESS_FORBIDDEN');
  const forbidden = '你沒有權限執行這個操作';
  it.each([
    ['踢出', '被拒', refused, forbidden],
    ['踢出', '成功', undefined, '已將森野踢出隊伍。'],
    ['接受申請', '被拒', refused, forbidden],
    ['接受申請', '成功', undefined, '小莓果已加入隊伍。'],
    ['婉拒申請', '成功', undefined, '已婉拒小莓果的申請。'],
    ['編輯房間', '被拒', refused, forbidden],
    ['編輯房間', '成功', undefined, '已儲存。'],
    ['調整條件', '被拒', refused, forbidden],
    ['調整條件', '成功', undefined, '已儲存。'],
    ['調整空位', '成功', undefined, '已儲存。'],
    ['隱藏房間', '成功', undefined, '已儲存。'],
    ['關閉房間', '失敗', () => problem(500, 'SYSTEM_INTERNAL_ERROR'), '伺服器發生錯誤，請稍後再試'],
    ['關閉房間', '被拒', refused, '你已不是房主。'],
  ] as const)('%s送出後降職，視窗收起仍說明後端的結果（%s）', async (name, _, reply, text) => {
    const page = await openManaged(busyRoom());
    const { state, demote, client } = page;
    const gate = pendingResponse();
    const send = sending(page, name);
    const accept = send.getMockImplementation();
    let done: Response | undefined;
    send.mockImplementationOnce(async (...sent) => {
      if (!reply) done = await accept?.(...sent);
      return gate.promise;
    });
    await submit(name);
    await waitFor(() => {
      expect(send).toHaveBeenCalledOnce();
    });
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    demote();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    gate.resolve(reply ? reply() : (done ?? HttpResponse.error()));
    await waitFor(() => {
      expect(alerts()).toEqual([text]);
    });
    await settled(client);
    expect(alerts()).toEqual([text]);
    expect(button('離開隊伍')).toBeTruthy();
    expect(send).toHaveBeenCalledOnce();
  });

  const open = async () => within(await screen.findByRole('dialog'));

  it.each([
    ['離開看房', 'PARTY_PASSWORD_REQUIRED'],
    ['離開看房', 'PARTY_NOT_FOUND'],
    ['關閉房間', 'PARTY_NOT_FOUND'],
  ] as const)('%s送出後先收到撤銷，重讀回 %s，仍照成功的結果回到大廳', async (operation, code) => {
    serveMember();
    const closing = operation === '關閉房間';
    const { read, exit, close } = serveParty(
      closing
        ? as({ is_manager: true }, { scope: 'GUILD', guild_id: guildId })
        : as({ is_visitor: true }, { requires_password: true }),
    );
    const { router, client } = await openApp(path);
    socket();
    await screen.findByRole('button', { name: closing ? '關閉房間' : '離開房間' });
    await settled(client);
    const gate = pendingResponse();
    const send = closing ? close : exit;
    send.mockImplementationOnce(() => gate.promise);
    if (closing) {
      fireEvent.click(button('關閉房間'));
      confirm('關閉房間');
    } else fireEvent.click(button('離開房間'));
    await waitFor(() => {
      expect(send).toHaveBeenCalledOnce();
    });
    read.mockClear();
    read.mockImplementation(() => problem(code === 'PARTY_NOT_FOUND' ? 404 : 403, code));
    revoke();
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(client.isFetching()).toBe(0);
    });
    expect(router.state.location.pathname).toBe(path);
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    await settled(client);
    expect(screen.queryByText('這間房已關閉或不再公開。')).toBeNull();
    expect(screen.queryByText('你已被移出這支隊伍。')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('離隊前送出的詳情在離隊成功後才收到，不恢復房間', async () => {
    serveMember();
    const initial = as({ is_member: true }, { channel: '16', note: '集合地點' }, [seat, slot(6)]);
    const { read, leave } = serveParty(initial, { characters: [hoshino] });
    const { client } = await openApp(path);
    socket();
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    await settled(client);
    const gate = pendingResponse();
    const late = pendingResponse();
    leave.mockImplementationOnce(() => gate.promise);
    confirm('離開隊伍');
    await waitFor(() => {
      expect(leave).toHaveBeenCalledOnce();
    });
    read.mockClear();
    read.mockImplementationOnce(() => late.promise).mockImplementation(() => limited());
    revoke();
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await advance(50);
    late.resolve(HttpResponse.json(initial));
    await screen.findByRole('button', { name: /秒後可重試/ });
    await settled(client);
    expect(main()).not.toContain('16 頻');
    expect(screen.queryByRole('button', { name: '離開隊伍' })).toBeNull();
  });

  it('儲存條件前的核對被閒置提醒的重讀取代時，等新的結果再決定是否送出', async () => {
    const page = await openManaged(busyRoom());
    const { read, state, editSlot, client } = page;
    const stale = pendingResponse();
    read.mockClear();
    read.mockImplementationOnce(() => stale.promise);
    await submit('調整條件');
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    state.party = {
      ...state.party,
      revision: 9,
      slots: state.party.slots.map((item) => (item.slot_order === 7 ? slot(7, mine(berry)) : item)),
    };
    const notice = idleNotice(id, 'WARNED');
    emit('notification.created', { ...notice, notification_id: notice.id }, 'account:1');
    expect(await screen.findByText('第 7 席剛有人加入，條件沒有儲存。')).toBeTruthy();
    stale.resolve(HttpResponse.error());
    await settled(client);
    expect(read.mock.calls.length).toBeGreaterThan(1);
    expect(editSlot).not.toHaveBeenCalled();
  });

  it.each([
    ['離開房間', '重試成功後'],
    ['離開房間', '重試成功前'],
    ['關閉房間', '重試成功後'],
    ['關閉房間', '重試成功前'],
  ])('%s等待結果時身分核對失敗一次，在%s收到成功都回到大廳', async (name, order) => {
    serveMember();
    const closing = name === '關閉房間';
    const { exit, close } = serveParty(
      as(closing ? { is_manager: true } : { is_visitor: true }, { requires_password: true }),
    );
    const { router, client } = await openApp(path);
    socket();
    await screen.findByRole('button', { name });
    await settled(client);
    const gate = pendingResponse();
    const send = closing ? close : exit;
    send.mockImplementationOnce(() => gate.promise);
    fireEvent.click(button(name));
    if (closing) confirm(name);
    await waitFor(() => {
      expect(send).toHaveBeenCalledOnce();
    });
    const check = vi.fn(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    server.use(http.get(base + '/me', check, { once: true }));
    const retried = client.invalidateQueries({ queryKey: ['identity', 'me'] });
    await waitFor(() => {
      expect(client.getQueryState(['identity', 'me'])?.fetchFailureCount).toBe(1);
    });
    const done = new HttpResponse(null, { status: 204 });
    if (order === '重試成功前') gate.resolve(done);
    await act(() => retried);
    expect(client.getQueryState(['identity', 'me'])?.status).toBe('success');
    gate.resolve(done);
    revoke();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('驗證已失效，請重新輸入密碼。')).toBeNull();
  });

  const unconfirmed = '無法確認房間是否已關閉，請稍後再試。';
  it.each(
    (
      [
        ['已不是房主', '你已不是房主。'],
        ['仍是房主', unconfirmed],
        ['找不到房間', undefined],
        ['房間已關閉', undefined],
        ['受限', unconfirmed],
      ] as const
    ).flatMap(([result, text]) =>
      (['重讀完成後', '重讀回覆前'] as const).map((order) => [order, result, text] as const),
    ),
  )('關房送出後降職，%s收到 404，重讀結果為%s時照結果說明', async (order, result, text) => {
    const page = await openManaged(busyRoom());
    const { state, demote, close, read, client, router } = page;
    const gate = pendingResponse();
    close.mockImplementationOnce(() => gate.promise);
    await submit('關閉房間');
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    const member = as({ is_member: true }).viewer;
    const reply = () => {
      if (result === '找不到房間') return problem(404, 'PARTY_NOT_FOUND');
      return result === '受限' ? limited() : HttpResponse.json(state.party);
    };
    if (result === '已不是房主') state.party = { ...state.party, viewer: member };
    if (result === '房間已關閉') state.party = { ...state.party, status: 'CLOSED', viewer: member };
    const late = pendingResponse();
    read.mockClear();
    if (order === '重讀回覆前') read.mockImplementationOnce(() => late.promise);
    else read.mockImplementationOnce(() => HttpResponse.json(busyRoom()));
    read.mockImplementation(reply);
    demote();
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
      if (order === '重讀完成後') expect(client.isFetching()).toBe(0);
    });
    gate.resolve(problem(404, 'PARTY_NOT_FOUND'));
    await advance(50);
    late.resolve(reply());
    if (text) await screen.findByText(text);
    else
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/');
      });
    await settled(client);
    expect(screen.queryByText(text ?? '這間房已關閉或不再公開。') !== null).toBe(!!text);
    expect(router.state.location.pathname).toBe(text ? path : '/');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(close).toHaveBeenCalledOnce();
  });

  describe('同一次降職由多個來源先後得知', () => {
    type Page = Awaited<ReturnType<typeof openManaged>>;
    type Source = '公會的職務推播' | '帳號的職務推播' | '幹部房撤銷' | '會籍清單';
    const sources: Record<Source, (page: Page) => void | Promise<void>> = {
      公會的職務推播: ({ change }) => {
        change('MEMBER');
      },
      帳號的職務推播: ({ change }) => {
        change('MEMBER', 'account:1');
      },
      幹部房撤銷: ({ revokeOfficers }) => {
        revokeOfficers();
      },
      會籍清單: async ({ client, membership }) => {
        membership.my_role = 'MEMBER';
        await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
      },
    };
    const note = () => dialog('調整第 7 席').getByLabelText<HTMLInputElement>('空位備註');
    /** 得知降職後收起一次，重讀後本人仍帶隊，重新開始編輯。 */
    async function restart(page: Page, source: Source) {
      page.read.mockClear();
      await sources[source](page);
      await waitFor(() => {
        expect(page.read).toHaveBeenCalledOnce();
      });
      fireEvent.click(await screen.findByRole('button', { name: '調整條件，第 7 席' }));
      fireEvent.change((await open()).getByLabelText('空位備註'), { target: { value: '缺祈禱' } });
    }
    async function lose(page: Page, source: Source) {
      await restart(page, source);
      await settled(page.client);
      page.read.mockClear();
    }

    it.each([
      ['幹部房撤銷', '公會的職務推播', '帳號的職務推播', '會籍清單'],
      ['公會的職務推播', '帳號的職務推播', '幹部房撤銷', '會籍清單'],
      ['會籍清單', '幹部房撤銷', '公會的職務推播', '帳號的職務推播'],
    ] as const)('%s先到，之後的%s、%s與%s都不再收起', async (first, ...rest) => {
      const page = await openManaged(busyRoom());
      await lose(page, first);
      for (const source of rest) {
        await sources[source](page);
        await settled(page.client);
        expect(note().value).toBe('缺祈禱');
      }
      expect(alerts()).toEqual([]);
      expect(page.read).not.toHaveBeenCalled();
    });

    it('會籍清單還沒讀到時，第二則通知也不再收起', async () => {
      const gate = pendingResponse();
      const page = await openManaged(busyRoom(), [], () => gate.promise);
      await lose(page, '幹部房撤銷');
      await sources.公會的職務推播(page);
      await sources.帳號的職務推播(page);
      gate.resolve(HttpResponse.json({ items: [page.membership], next_cursor: null }));
      await settled(page.client);
      expect(note().value).toBe('缺祈禱');
      expect(alerts()).toEqual([]);
      expect(page.read).not.toHaveBeenCalled();
    });

    it('降職前送出的會籍清單晚到時不當成復職，之後的通知不再收起', async () => {
      const page = await openManaged(busyRoom());
      const { client, membership, read } = page;
      const old = { ...membership };
      const gate = pendingResponse();
      const list = vi.fn(() => gate.promise);
      server.use(http.get(base + '/me/guilds', list, { once: true }));
      act(() => void client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
      await waitFor(() => {
        expect(list).toHaveBeenCalledOnce();
      });
      await restart(page, '幹部房撤銷');
      await advance(300);
      read.mockClear();
      expect(old.my_role).toBe('OFFICER');
      gate.resolve(HttpResponse.json({ items: [old], next_cursor: null }));
      await settled(client);
      for (const source of ['公會的職務推播', '帳號的職務推播', '會籍清單'] as const) {
        await sources[source](page);
        await settled(client);
        expect(note().value).toBe('缺祈禱');
      }
      expect(alerts()).toEqual([]);
      expect(read).not.toHaveBeenCalled();
    });

    it.each(['職務推播', '會籍清單', '重新連線'])(
      '以%s得知復職後再次降職，仍要收起',
      async (source) => {
        const page = await openManaged(busyRoom());
        await lose(page, '公會的職務推播');
        if (source === '職務推播') page.change('OFFICER', 'account:1');
        else {
          page.membership.my_role = 'OFFICER';
          if (source === '會籍清單')
            await act(() => page.client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
          else emit('system.resync', {}, 'account:1');
        }
        await settled(page.client);
        page.read.mockClear();
        page.revokeOfficers();
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBeNull();
          expect(page.read).toHaveBeenCalled();
        });
      },
    );
  });

  it('編輯中還沒送出就降職，收起視窗並說明沒有送出', async () => {
    const { state, demote, client, editSlot } = await openManaged(
      { ...guildRoom({ is_member: true }), slots: [seat, slot(6)] },
      [],
    );
    fireEvent.click(await screen.findByRole('button', { name: '調整條件，第 6 席' }));
    fireEvent.change((await open()).getByLabelText('空位備註'), { target: { value: '缺祈禱' } });
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    demote();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await settled(client);
    expect(alerts()).toEqual(['房間資格剛有變動，這次修改沒有送出。']);
    expect(editSlot).not.toHaveBeenCalled();
  });

  it('隱藏房間還在核對身分就降職，不送出並說明原因', async () => {
    const page = await openManaged(guildRoom({ is_member: true }));
    const { state, identity, demote, client, edit } = page;
    const gate = pendingResponse();
    const check = vi.fn(() => gate.promise);
    server.use(http.get(base + '/me', check, { once: true }));
    void client.refetchQueries({ queryKey: ['identity', 'me'] });
    await waitFor(() => {
      expect(check).toHaveBeenCalledOnce();
    });
    fireEvent.click(button('隱藏房間'));
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    demote();
    gate.resolve(HttpResponse.json(identity.me));
    await screen.findByRole('button', { name: '離開隊伍' });
    await settled(client);
    expect(alerts()).toEqual(['房間資格剛有變動，這次操作沒有送出。']);
    expect(edit).not.toHaveBeenCalled();
  });

  it('關閉編輯視窗後才降職，不說明有修改沒有送出', async () => {
    const { state, demote, client } = await openManaged(
      { ...guildRoom({ is_member: true }), slots: [seat, slot(6)] },
      [],
    );
    fireEvent.click(await screen.findByRole('button', { name: '調整條件，第 6 席' }));
    (await open()).getByLabelText('空位備註');
    fireEvent.click(dialog('調整第 6 席').getByRole('button', { name: '取消' }));
    state.party = { ...state.party, viewer: as({ is_member: true }).viewer };
    demote();
    await screen.findByRole('button', { name: '離開隊伍' });
    await settled(client);
    expect(alerts()).toEqual([]);
  });

  it('視窗隨房間收起後收到踢出通知，不被一般的失敗說明蓋掉', async () => {
    serveMember();
    const { read, leave, state } = serveParty(
      as({ is_member: true }, { note: '集合地點' }, [
        slot(5, { member: seated(hoshino) }),
        slot(6),
      ]),
      { characters: [hoshino] },
    );
    const { client } = await openApp(path);
    socket();
    fireEvent.click(await screen.findByRole('button', { name: '離開隊伍' }));
    await settled(client);
    const gate = pendingResponse();
    leave.mockImplementationOnce(() => gate.promise);
    confirm('離開隊伍');
    await waitFor(() => {
      expect(leave).toHaveBeenCalledOnce();
    });
    state.party = party(2);
    read.mockClear();
    revoke();
    emit(
      'notification.created',
      {
        notification_id: 'n',
        type: 'party.member_kicked',
        data: { party_id: id, character_id: hoshino.id },
        actor: null,
        created_at: '2026-12-24T12:00:00Z',
      },
      'account:1',
    );
    await shown('隊伍詳情');
    gate.resolve(problem(404, 'PARTY_MEMBER_NOT_FOUND'));
    await settled(client);
    expect(alerts()).toEqual(['星野凜已被踢出這支隊伍。']);
  });
});
