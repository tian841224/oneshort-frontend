import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { base, guest, member, pendingResponse, problem } from '../identity/fixtures';
import { room as partyRoom } from '../party/fixtures';
import { FakeSocket } from '../../mocks/fake-socket';
import { advance, button, openApp } from '../../mocks/app';
import { notifySessionChanged } from '../../shared/api';
import type { GuildDetail, GuildMember, PendingRequest } from './api';

const id = '01a23ecd-d6b0-7a12-8256-2496582960b1';
const room = 'guild:' + id;
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const first: GuildDetail = {
  id,
  name: '新月',
  my_role: 'LEADER',
  created_by: member.account.id,
  join_mode: 'OPEN',
  min_level: 0,
  capacity: null,
  description_html: null,
  updated_at: '2026-12-24T08:00:00Z',
  created_at: '2026-12-24T08:00:00Z',
  member_count: 2,
  icon_version: null,
  officers: [],
};

function serve(guild: GuildDetail, anonymous = false) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  let current = guild;
  const empty = { items: [], next_cursor: null };
  server.use(
    http.get(base + '/me', () =>
      anonymous
        ? problem(401, 'ACCESS_SESSION_REQUIRED')
        : HttpResponse.json({ ...member, character: guest.character }),
    ),
    http.get(base + '/me/characters', () =>
      HttpResponse.json({ ...empty, items: [guest.character] }),
    ),
    http.get(base + '/guilds/' + id, () => HttpResponse.json(current)),
    http.get(base + '/guilds', () => HttpResponse.json(empty)),
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({
        items: current.my_role ? [{ ...current, joined_at: current.created_at }] : [],
        next_cursor: null,
      }),
    ),
  );
  return (data: Partial<GuildDetail>) => {
    current = { ...current, ...data };
  };
}

async function view(guild: GuildDetail, anonymous = false) {
  const update = serve(guild, anonymous);
  const { router, client } = await openApp('/guilds/' + id);
  await within(screen.getByRole('main')).findByText('新月');
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  return { router, client, socket, update };
}

const homePath = '/guilds/' + id;
const memberPath = homePath + '/members';
const officerRoom = room + ':officers';

it.each(['同一會籍', '重新入會'])('重新同步時，核對完成才能恢復%s的設定操作', async (kind) => {
  serve(first);
  const leader = { ...first, joined_at: first.created_at };
  server.use(
    http.get(base + '/me/guilds', () => HttpResponse.json({ items: [leader], next_cursor: null })),
  );
  const { client } = await openApp(homePath);
  fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
  await screen.findByLabelText('公會名稱');
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  fireEvent.change(screen.getByLabelText('公會名稱'), { target: { value: '上一段會籍的名稱' } });
  fireEvent.click(button('解散公會'));
  await screen.findByRole('dialog', { name: '解散公會' });
  const pending = pendingResponse();
  const list = vi.fn(async () => (await pending.promise).clone());
  const detailKey = ['guild', 'detail', id, member.account.id];
  const before = client.getQueryState(detailKey)?.dataUpdateCount ?? 0;
  server.use(http.get(base + '/me/guilds', list));
  try {
    act(() => {
      socket.emit('system.resync');
    });
    await waitFor(() => {
      expect(list).toHaveBeenCalled();
      expect(client.getQueryState(detailKey)?.dataUpdateCount).toBeGreaterThan(before);
      expect(client.isFetching()).toBe(1);
    });
    expect(screen.queryByRole('dialog', { name: '解散公會' })).toBeNull();
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
  } finally {
    const joined_at = kind === '同一會籍' ? first.created_at : '2026-12-29T01:00:00Z';
    pending.resolve(HttpResponse.json({ items: [{ ...leader, joined_at }], next_cursor: null }));
  }
  if (kind === '同一會籍') await screen.findByRole('dialog', { name: '解散公會' });
  else {
    expect((await screen.findByLabelText<HTMLInputElement>('公會名稱')).value).toBe(first.name);
    expect(screen.queryByRole('dialog')).toBeNull();
  }
});

it.each(['詳情', '清單'])(
  '首次開啟時%s先回覆，兩份職務不同就先撤下管理權限並重讀詳情',
  async (early) => {
    serve(first);
    const list = pendingResponse();
    const stale = pendingResponse();
    const verified = pendingResponse();
    const mine = vi.fn(() => list.promise);
    const detail = vi.fn(() => verified.promise).mockImplementationOnce(() => stale.promise);
    server.use(http.get(base + '/me/guilds', mine), http.get(base + homePath, detail));
    const { client } = await openApp(homePath);
    await waitFor(() => {
      expect(detail).toHaveBeenCalledOnce();
      expect(mine).toHaveBeenCalledOnce();
    });
    const current = { ...first, my_role: 'MEMBER', joined_at: first.created_at };
    const replyList = async () => {
      list.resolve(HttpResponse.json({ items: [current], next_cursor: null }));
      await waitFor(() => {
        expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([current]);
      });
    };
    if (early === '詳情') {
      stale.resolve(HttpResponse.json(first));
      await waitFor(() => {
        expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject(
          first,
        );
      });
      expect(screen.queryByRole('button', { name: '新增公告' })).toBeNull();
      await replyList();
    } else {
      await replyList();
      stale.resolve(HttpResponse.json(first));
    }
    await waitFor(() => {
      expect(detail).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
      expect(screen.queryByRole('button', { name: '新增公告' })).toBeNull();
    });
    verified.resolve(HttpResponse.json({ ...first, my_role: 'MEMBER' }));
    await screen.findByRole('heading', { name: '公會公告' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
    expect(screen.queryByRole('button', { name: '新增公告' })).toBeNull();
  },
);

it('第一次讀取詳情晚於新會籍，舊的非成員回應不得刪掉已確認的新會籍', async () => {
  serve(first);
  const current = { ...first, my_role: 'MEMBER', joined_at: first.created_at };
  const mine = vi.fn(() => HttpResponse.json({ items: [current], next_cursor: null }));
  const initial = pendingResponse();
  const detail = vi
    .fn<() => Promise<Response>>(() => Promise.resolve(HttpResponse.json(current)))
    .mockImplementationOnce(() => initial.promise);
  server.use(http.get(base + '/me/guilds', mine), http.get(base + homePath, detail));
  const { client } = await openApp(homePath);
  const key = ['guild', 'mine', member.account.id];
  await waitFor(() => {
    expect(detail).toHaveBeenCalledOnce();
    expect(client.getQueryData(key)).toEqual([current]);
  });
  initial.resolve(HttpResponse.json({ ...first, my_role: null }));
  await screen.findByRole('heading', { name: '公會公告' });
  expect(client.getQueryData(key)).toEqual([current]);
  expect(mine).toHaveBeenCalledOnce();
  expect(detail).toHaveBeenCalledTimes(2);
});

it('詳情先於第一份清單，下一份清單確認同職務重新入會時要先重讀詳情', async () => {
  serve(first);
  const initial = pendingResponse();
  const current = { ...first, joined_at: first.created_at };
  const key = ['guild', 'mine', member.account.id];
  server.use(http.get(base + '/me/guilds', () => initial.promise, { once: true }));
  const { client } = await openApp(homePath);
  await waitFor(() => {
    expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject(first);
  });
  initial.resolve(HttpResponse.json({ items: [current], next_cursor: null }));
  await screen.findByRole('link', { name: '公會設定' });
  await waitFor(() => {
    expect(client.getQueryData(key)).toEqual([current]);
    expect(client.isFetching()).toBe(0);
  });
  const replacement = { ...current, joined_at: '2026-12-29T01:00:00Z' };
  const next = pendingResponse();
  const reread = vi.fn(() => next.promise);
  server.use(
    http.get(base + homePath, reread),
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({ items: [replacement], next_cursor: null }),
    ),
  );
  try {
    await act(() => client.invalidateQueries({ queryKey: key }));
    await waitFor(() => {
      expect(reread).toHaveBeenCalledOnce();
      expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
    });
  } finally {
    next.resolve(HttpResponse.json(first));
  }
  await screen.findByRole('link', { name: '公會設定' });
});

const request = {
  id: '01a23ecd-d6b0-7a12-8256-2496582960b2',
  account_id: '01a23ecd-d6b0-7a12-8256-2496582960b3',
  display_name: '待審旅人',
  created_at: first.created_at,
  player_code: null,
} satisfies PendingRequest;
const target = {
  account_id: '01a23ecd-d6b0-7a12-8256-2496582960b4',
  display_name: '公會旅人',
  joined_at: first.created_at,
  player_code: null,
  role: 'MEMBER',
} satisfies GuildMember;

function serveLists(next?: 'members' | 'join-requests') {
  const requests = vi.fn(() =>
    HttpResponse.json({ items: [request], next_cursor: next === 'join-requests' ? 'next' : null }),
  );
  const members = vi.fn(() =>
    HttpResponse.json({ items: [target], next_cursor: next === 'members' ? 'next' : null }),
  );
  const delayed = pendingResponse();
  const more = vi.fn(() => delayed.promise);
  server.use(
    http.get(base + memberPath, ({ request }) =>
      new URL(request.url).searchParams.has('cursor') ? more() : members(),
    ),
    http.get(base + homePath + '/join-requests', ({ request }) =>
      new URL(request.url).searchParams.has('cursor') ? more() : requests(),
    ),
  );
  return { members, requests, more, delayed };
}

async function officerView(next?: 'members' | 'join-requests') {
  const update = serve(first);
  const lists = serveLists(next);
  const { client, router } = await openApp(memberPath);
  await screen.findByText('待審旅人');
  await screen.findByText('公會旅人');
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  await waitFor(() => {
    expect(socket.rooms('subscribe')).toContain(officerRoom);
    if (next) expect(lists.more).toHaveBeenCalledOnce();
    else expect(client.isFetching()).toBe(0);
  });
  return { ...lists, client, router, socket, update };
}

it.each(['會長操作', '收到推播'])(
  '%s調整他人職務時更新詳情和名單，保留本人的會籍及待審清單',
  async (source) => {
    const { client, socket, requests } = await officerView();
    const officer = { ...target, role: 'OFFICER' } satisfies GuildMember;
    const detail = vi.fn(() => HttpResponse.json({ ...first, officers: [officer] }));
    const mine = vi.fn(() =>
      HttpResponse.json({
        items: [{ ...first, joined_at: first.created_at }],
        next_cursor: null,
      }),
    );
    requests.mockClear();
    const roster = vi.fn(() => HttpResponse.json({ items: [officer], next_cursor: null }));
    server.use(
      http.get(base + memberPath, roster),
      http.get(base + homePath, detail),
      http.get(base + '/me/guilds', mine),
      http.patch(
        base + memberPath + '/' + target.account_id,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    if (source === '會長操作') fireEvent.click(button('升為幹部'));
    else
      act(() => {
        socket.emit(
          'guild.member_role_changed',
          { guild_id: id, account_id: target.account_id, role: 'OFFICER' },
          room,
        );
      });
    await screen.findByRole('button', { name: '降為成員' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(detail).toHaveBeenCalled();
    expect(roster).toHaveBeenCalled();
    expect(mine).not.toHaveBeenCalled();
    expect(requests).not.toHaveBeenCalled();
    expect(screen.getByText('待審旅人')).toBeTruthy();
  },
);

function holdDetail() {
  const detail = pendingResponse();
  const reread = vi.fn(() => detail.promise);
  server.use(http.get(base + homePath, reread, { once: true }));
  return { reread, detail };
}

async function expectOfficerAccessRemoved(socket: FakeSocket) {
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: '入會審核' })).toBeNull();
    expect(screen.queryByText('待審旅人')).toBeNull();
    expect(screen.queryByRole('dialog', { name: '婉拒入會申請' })).toBeNull();
    expect(
      socket.readyState === FakeSocket.CLOSED || socket.rooms('unsubscribe').includes(officerRoom),
    ).toBe(true);
  });
}

it.each([room, officerRoom])(
  '訂閱 %s 遇到暫時錯誤且沒有重試時間，不因重查職務反覆訂閱',
  async (name) => {
    const { socket, client } = await officerView();
    const { detail, reread } = holdDetail();
    const subscription = socket.sent.find(
      (frame) => frame.op === 'subscribe' && frame.room === name,
    );
    expect(subscription?.ref).toBeDefined();
    try {
      act(() => {
        socket.receive({
          op: 'error',
          ref: subscription?.ref,
          code: 'SYSTEM_INTERNAL_ERROR',
          message: '',
        });
      });
      expect(client.isFetching()).toBe(0);
      expect(reread).not.toHaveBeenCalled();
      expect(screen.getByText('待審旅人')).toBeTruthy();
      expect(socket.rooms('unsubscribe')).not.toContain(name);
    } finally {
      detail.resolve(HttpResponse.json(first));
    }
  },
);

it.each(['待審清單', '幹部房', '核對期間送出的婉拒'])(
  '%s拒絕授權後重讀失敗，即使復職也必須重新選取申請並填寫原因',
  async (source) => {
    const { socket, client } = await officerView();
    fireEvent.click(button('婉拒'));
    fireEvent.change(await screen.findByLabelText('婉拒原因（選填）'), {
      target: { value: '先前幹部的草稿' },
    });
    server.use(
      http.get(base + homePath, () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    if (source === '待審清單') {
      server.use(
        http.get(base + homePath + '/join-requests', () => problem(403, 'GUILD_FORBIDDEN'), {
          once: true,
        }),
      );
      await act(() => client.invalidateQueries({ queryKey: ['guild', 'requests', id] }));
    } else if (source === '核對期間送出的婉拒') {
      const write = pendingResponse();
      const patch = vi.fn(() => write.promise);
      const list = pendingResponse();
      const read = vi.fn(async () => (await list.promise).clone());
      server.use(
        http.patch(base + homePath + '/join-requests/' + request.id, patch),
        http.get(base + '/me/guilds', read),
      );
      try {
        fireEvent.click(button('確認婉拒'));
        await waitFor(() => {
          expect(patch).toHaveBeenCalledOnce();
        });
        act(() => {
          void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
        });
        await waitFor(() => {
          expect(read).toHaveBeenCalledOnce();
        });
        write.resolve(problem(403, 'GUILD_FORBIDDEN'));
        await expectOfficerAccessRemoved(socket);
        expect(read).toHaveBeenCalledOnce();
        expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(1);
      } finally {
        write.resolve(problem(403, 'GUILD_FORBIDDEN'));
        list.resolve(
          HttpResponse.json({
            items: [{ ...first, joined_at: first.created_at }],
            next_cursor: null,
          }),
        );
      }
    } else {
      const subscription = socket.sent.find(
        (frame) => frame.op === 'subscribe' && frame.room === officerRoom,
      );
      expect(subscription?.ref).toBeDefined();
      act(() => {
        socket.receive({
          op: 'error',
          ref: subscription?.ref,
          code: 'ACCESS_FORBIDDEN',
          message: '',
        });
      });
    }
    const retry = await within(screen.getByRole('main')).findByRole('button', { name: '重試' });
    await expectOfficerAccessRemoved(socket);
    fireEvent.click(retry);
    await screen.findByRole('heading', { name: '入會審核' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByDisplayValue('先前幹部的草稿')).toBeNull();
    expect(screen.getByText('待審旅人')).toBeTruthy();
    fireEvent.click(button('婉拒'));
    expect(screen.getByLabelText<HTMLTextAreaElement>('婉拒原因（選填）').value).toBe('');
  },
);

it.each([room, officerRoom])('訂閱 %s 被拒絕時立即撤下待審資料並重驗會員資格', async (name) => {
  const { socket, update } = await officerView();
  const { detail, reread } = holdDetail();
  const subscription = socket.sent.find((frame) => frame.op === 'subscribe' && frame.room === name);
  const role = { my_role: 'MEMBER' } as const;
  update(role);
  try {
    act(() => {
      socket.receive({
        op: 'error',
        ref: subscription?.ref,
        code: 'ACCESS_FORBIDDEN',
        message: '',
      });
    });
    await expectOfficerAccessRemoved(socket);
    expect(reread).toHaveBeenCalledOnce();
  } finally {
    detail.resolve(HttpResponse.json({ ...first, ...role }));
  }
  await screen.findByText('公會旅人');
  expect(screen.queryByText('待審旅人')).toBeNull();
});

it('重新同步後立刻確認仍是會長，會重新訂閱並接收新的入會申請', async () => {
  const { socket, requests, client } = await officerView();
  vi.spyOn(Math, 'random').mockReturnValue(0.9);
  act(() => {
    socket.emit('system.resync');
  });
  await waitFor(() => {
    expect(socket.rooms('subscribe').filter((name) => name === officerRoom)).toHaveLength(2);
    expect(socket.rooms('subscribe').filter((name) => name === room)).toHaveLength(2);
    expect(client.isFetching()).toBe(0);
  });
  const before = requests.mock.calls.length;
  act(() => {
    socket.emit('guild.join_request.created', { guild_id: id, request_id: 'later' }, officerRoom);
  });
  await waitFor(() => {
    expect(requests).toHaveBeenCalledTimes(before + 1);
  });
});

it('重新同步時撤下幹部訂閱與待審資料，重驗降職後只訂閱一般成員房間', async () => {
  const { socket, update } = await officerView();
  const { detail, reread } = holdDetail();
  const role = { my_role: 'MEMBER' } as const;
  update(role);
  try {
    act(() => {
      socket.emit('system.resync');
    });
    await expectOfficerAccessRemoved(socket);
    expect(reread).toHaveBeenCalledOnce();
    expect(socket.rooms('subscribe').filter((name) => name === officerRoom)).toHaveLength(1);
    expect(socket.rooms('subscribe').filter((name) => name === room)).toHaveLength(1);
    expect(screen.queryByText('公會旅人')).toBeNull();
  } finally {
    detail.resolve(HttpResponse.json({ ...first, ...role }));
  }
  await screen.findByText('公會旅人');
  expect(socket.rooms('subscribe').filter((name) => name === room)).toHaveLength(2);
  expect(socket.rooms('subscribe').filter((name) => name === officerRoom)).toHaveLength(1);
  expect(screen.queryByText('待審旅人')).toBeNull();
});

it('會長轉讓成功後不等撤銷通知或詳情重讀完成，立即收起待審資料及退訂幹部房', async () => {
  const { socket, requests, members, client, update } = await officerView();
  const { reread, detail } = holdDetail();
  const transfer = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(http.post(base + homePath + '/leadership-transfers', transfer));
  fireEvent.click(button('轉讓會長'));
  fireEvent.click(button('確認轉讓'));
  await waitFor(() => {
    expect(transfer).toHaveBeenCalledOnce();
    expect(reread).toHaveBeenCalledOnce();
  });
  await expectOfficerAccessRemoved(socket);
  expect(requests).toHaveBeenCalledOnce();
  expect(members).toHaveBeenCalledOnce();
  update({ my_role: 'MEMBER' });
  detail.resolve(HttpResponse.json({ ...first, my_role: 'MEMBER' }));
  await screen.findByText('公會旅人');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  expect(screen.queryByRole('button', { name: '轉讓會長' })).toBeNull();
  expect(requests).toHaveBeenCalledOnce();
});

it.each([
  ['join-requests', 403, 'GUILD_FORBIDDEN', 'MEMBER'],
  ['members', 404, 'GUILD_NOT_FOUND', null],
] as const)(
  '%s 下一頁回 %s 時不沿用舊權限，詳情延遲也不會再讀取受限資料',
  async (resource, status, code, role) => {
    const { client, router, socket, update, requests, members, more, delayed } =
      await officerView(resource);
    const { reread, detail } = holdDetail();
    delayed.resolve(problem(status, code));
    await waitFor(() => {
      expect(reread).toHaveBeenCalledOnce();
    });
    await expectOfficerAccessRemoved(socket);
    if (!role) expect(screen.queryByText('公會旅人')).toBeNull();
    act(() => {
      socket.emit('guild.join_request.created', { guild_id: id, request_id: 'later' }, officerRoom);
    });
    expect(requests).toHaveBeenCalledOnce();
    expect(members).toHaveBeenCalledOnce();
    update({ my_role: role });
    detail.resolve(HttpResponse.json({ ...first, my_role: role }));
    if (role) await screen.findByText('公會旅人');
    else await screen.findByRole('heading', { name: '公會首頁' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(router.state.location.pathname).toBe(role ? memberPath : homePath);
    expect(requests).toHaveBeenCalledOnce();
    expect(more).toHaveBeenCalledOnce();
    if (!role) expect(members).toHaveBeenCalledOnce();
  },
);

it('待審下一頁收到不完整的 401，身分重讀期間撤下舊資料及幹部訂閱', async () => {
  const { socket, delayed, requests, more, update, router } = await officerView('join-requests');
  const identity = pendingResponse();
  const read = vi.fn(() => identity.promise);
  server.use(http.get(base + '/me', read, { once: true }));
  update({ my_role: null });
  delayed.resolve(
    new HttpResponse('{', {
      status: 401,
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  );
  await expectOfficerAccessRemoved(socket);
  await waitFor(() => {
    expect(read).toHaveBeenCalledOnce();
  });
  expect(screen.queryByText('公會旅人')).toBeNull();
  identity.resolve(problem(401, 'ACCESS_SESSION_REQUIRED'));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe(homePath);
  });
  expect(requests).toHaveBeenCalledOnce();
  expect(more).toHaveBeenCalledOnce();
});

it('待審讀取收到 503 與 Retry-After，倒數期間不因自動重試、推播或按鈕再次讀取', async () => {
  const { socket } = await officerView();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const read = vi.fn(() => {
    const response = problem(503, 'SYSTEM_INTERNAL_ERROR');
    response.headers.set('Retry-After', '30');
    return response;
  });
  server.use(http.get(base + homePath + '/join-requests', read));
  function event() {
    act(() => {
      socket.emit('guild.join_request.created', { guild_id: id, request_id: 'later' }, officerRoom);
    });
  }
  event();
  const retry = await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ });
  expect(retry.disabled).toBe(true);
  fireEvent.click(retry);
  event();
  await advance(15000);
  expect(read).toHaveBeenCalledOnce();
  await advance(16000);
  fireEvent.click(button('重試'));
  await waitFor(() => {
    expect(read).toHaveBeenCalledTimes(2);
  });
});

it.each(['members', 'join-requests'] as const)(
  '%s 第二頁倒數期間先收起舊操作，異動後重試從第一頁核對',
  async (resource) => {
    const { client, socket, more, delayed, members, requests } = await officerView(resource);
    const reviewing = resource === 'join-requests';
    const list = reviewing ? requests : members;
    const write = vi.fn(() => new HttpResponse(null, { status: 204 }));
    const reload = vi.fn(({ request }: { request: Request }) => {
      expect(new URL(request.url).searchParams.has('cursor')).toBe(false);
      return HttpResponse.json({ items: [], next_cursor: null });
    });
    server.use(
      http.get(base + homePath + '/' + resource, reload),
      http.patch(base + memberPath + '/' + target.account_id, write),
    );
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const limit = reviewing
      ? problem(429, 'REQUEST_RATE_LIMITED')
      : problem(503, 'SYSTEM_INTERNAL_ERROR');
    limit.headers.set('Retry-After', '30');
    delayed.resolve(limit);
    const retry = await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ });
    expect(retry.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: reviewing ? '接受' : '移除' })).toBeNull();
    if (reviewing) {
      fireEvent.click(button('升為幹部'));
      await waitFor(() => {
        expect(write).toHaveBeenCalledOnce();
      });
    } else {
      act(() => {
        socket.emit('guild.member_left', { guild_id: id, account_id: target.account_id }, room);
      });
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    await advance(31000);
    expect(reload).not.toHaveBeenCalled();
    expect(list).toHaveBeenCalledOnce();
    expect(more).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: reviewing ? '接受' : '移除' })).toBeNull();
    fireEvent.click(button('重試'));
    await screen.findByText(reviewing ? '目前沒有待審的入會申請。' : '目前沒有成員。');
    expect(reload).toHaveBeenCalledOnce();
    expect(screen.queryByText(reviewing ? '待審旅人' : '公會旅人')).toBeNull();
  },
);

it.each(['未登入', '訪客', '未入會會員'])(
  '%s 直接開啟成員網址會回公開首頁，不讀取或訂閱受限資料',
  async (identity) => {
    serve({ ...first, my_role: null }, identity === '未登入');
    if (identity === '訪客') server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    const { requests, members, more } = serveLists();
    const { router, client } = await openApp(memberPath);
    await screen.findByRole('heading', { name: '公會首頁' });
    await within(screen.getByRole('main')).findByText('新月');
    const socket = FakeSocket.last;
    act(() => {
      socket.accept();
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(router.state.location.pathname).toBe(homePath);
    expect(screen.queryByRole('link', { name: '公會成員' })).toBeNull();
    expect(members).not.toHaveBeenCalled();
    expect(requests).not.toHaveBeenCalled();
    expect(more).not.toHaveBeenCalled();
    expect(socket.rooms('subscribe')).not.toContain(room);
    expect(socket.rooms('subscribe')).not.toContain(officerRoom);
  },
);

it.each(['重讀待審申請', '核對婉拒操作'])(
  '%s 期間換成非成員，清除舊申請和視窗、退訂且不送出舊操作',
  async (stage) => {
    const { client, router, socket, update, requests } = await officerView();
    fireEvent.click(button('婉拒'));
    const input = screen.getByLabelText('婉拒原因（選填）');
    fireEvent.change(input, { target: { value: '原帳號的草稿' } });
    const delayed = pendingResponse();
    const gate = vi.fn(() => delayed.promise);
    const review = vi.fn(() => new HttpResponse(null, { status: 204 }));
    const checking = stage === '核對婉拒操作';
    server.use(
      http.patch(base + homePath + '/join-requests/' + request.id, review),
      http.get(checking ? base + '/me' : base + homePath + '/join-requests', gate, { once: true }),
    );
    if (checking) fireEvent.click(button('確認婉拒'));
    else
      act(() => {
        socket.emit(
          'guild.join_request.created',
          { guild_id: id, request_id: 'later' },
          officerRoom,
        );
      });
    await waitFor(() => {
      expect(gate).toHaveBeenCalledOnce();
    });
    expect(screen.getByDisplayValue('原帳號的草稿')).toBeTruthy();
    const nextMe = {
      ...member,
      character: guest.character,
      account: { ...member.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b5' },
    };
    update({ my_role: null });
    server.use(http.get(base + '/me', () => HttpResponse.json(nextMe)));
    if (checking) delayed.resolve(HttpResponse.json(nextMe));
    else
      act(() => {
        notifySessionChanged();
      });
    await expectOfficerAccessRemoved(socket);
    await screen.findByRole('heading', { name: '公會首頁' });
    if (!checking) delayed.resolve(HttpResponse.json({ items: [request], next_cursor: null }));
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(router.state.location.pathname).toBe(homePath);
    expect(screen.queryByDisplayValue('原帳號的草稿')).toBeNull();
    expect(screen.queryByText('待審旅人')).toBeNull();
    expect(requests).toHaveBeenCalledOnce();
    expect(review).not.toHaveBeenCalled();
  },
);

it('一般成員可開啟名單，但不會訂閱幹部房間或請求審核資料', async () => {
  const requests = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
  const members = vi.fn(() =>
    HttpResponse.json({
      items: [
        {
          account_id: member.account.id,
          display_name: '月光旅人',
          joined_at: first.created_at,
          role: 'MEMBER',
          player_code: null,
        },
      ],
      next_cursor: null,
    }),
  );
  server.use(
    http.get(base + '/guilds/' + id + '/members', members),
    http.get(base + '/guilds/' + id + '/join-requests', requests),
  );
  const { socket, router } = await view({ ...first, my_role: 'MEMBER' });
  fireEvent.click(await screen.findByRole('link', { name: '公會成員' }));
  await screen.findByText('月光旅人');
  expect(router.state.location.pathname).toBe('/guilds/' + id + '/members');
  expect(members).toHaveBeenCalled();
  expect(requests).not.toHaveBeenCalled();
  expect(socket.rooms('subscribe')).not.toContain(room + ':officers');
});

it('會長收到審核房間的撤銷後即收起待審資料，確認降職後仍可看一般名單', async () => {
  const requests = vi.fn(() =>
    HttpResponse.json({
      items: [
        {
          id: 'request',
          account_id: 'applicant',
          display_name: '待審旅人',
          created_at: first.created_at,
          player_code: null,
        },
      ],
      next_cursor: null,
    }),
  );
  server.use(
    http.get(base + '/guilds/' + id + '/members', () =>
      HttpResponse.json({ items: [], next_cursor: null }),
    ),
    http.get(base + '/guilds/' + id + '/join-requests', requests),
  );
  const { socket, update } = await view(first);
  fireEvent.click(await screen.findByRole('link', { name: '公會成員' }));
  await screen.findByText('待審旅人');
  expect(socket.rooms('subscribe')).toContain(room + ':officers');
  const reads = requests.mock.calls.length;
  act(() => {
    socket.emit(
      'guild.join_request.created',
      { guild_id: id, request_id: 'other' },
      room + ':officers',
    );
  });
  await waitFor(() => {
    expect(requests.mock.calls.length).toBeGreaterThan(reads);
  });
  update({ my_role: 'MEMBER' });
  act(() => {
    socket.emit(
      'subscription.revoked',
      { rooms: [room + ':officers'] },
      'account:' + member.account.id,
    );
  });
  await waitFor(() => {
    expect(screen.queryByText('待審旅人')).toBeNull();
  });
  await screen.findByRole('heading', { name: '公會成員' });
  expect(screen.queryByRole('button', { name: '接受' })).toBeNull();
});

it('公會詳情先得知降職時收起本人管理的房間一次，之後的通知與清單不再收起，復職後再降職仍收起', async () => {
  const { client, socket, update } = await view({ ...first, my_role: 'OFFICER' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  const managed = partyRoom(3, '會內炎魔房', { scope: 'GUILD', guild_id: id });
  const key = ['party', 'detail', managed.id, member.account.id];
  const manage = () => {
    client.setQueryData(key, { ...managed, viewer: { is_manager: true } });
  };
  const shown = () => client.getQueryData(key) !== undefined;
  /** 只重讀公會詳情，會籍清單還沒反映新的職務。 */
  const change = async (role: 'OFFICER' | 'MEMBER') => {
    update({ my_role: role });
    await act(() => client.invalidateQueries({ queryKey: ['guild', 'detail', id] }));
  };
  manage();
  await change('MEMBER');
  expect(shown()).toBe(false);

  manage();
  const account = 'account:' + member.account.id;
  const data = { guild_id: id, account_id: member.account.id, role: 'MEMBER' };
  act(() => {
    socket.emit('subscription.revoked', { room: officerRoom }, account);
    socket.emit('guild.member_role_changed', data, room);
    socket.emit('guild.member_role_changed', data, account);
  });
  await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  expect(shown()).toBe(true);

  await change('OFFICER');
  expect(shown()).toBe(true);
  await change('MEMBER');
  expect(shown()).toBe(false);
});

it.each([
  [401, 'ACCESS_SESSION_REQUIRED'],
  [403, 'ACCESS_MEMBER_REQUIRED'],
  [403, 'IDENTITY_ACCOUNT_BANNED'],
] as const)(
  '幹部專屬讀取收到 %i %s 時先收起本人管理的房間，確認仍是幹部後再降職仍會收起',
  async (status, code) => {
    const { client, socket, update } = await view({ ...first, my_role: 'OFFICER' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const managed = partyRoom(3, '會內炎魔房', { scope: 'GUILD', guild_id: id });
    const key = ['party', 'detail', managed.id, member.account.id];
    const manage = () => {
      client.setQueryData(key, { ...managed, viewer: { is_manager: true } });
    };
    manage();
    const requests = vi.fn(() => problem(status, code));
    server.use(
      http.get(base + homePath + '/members', () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
      http.get(base + homePath + '/join-requests', requests, { once: true }),
      http.get(base + homePath + '/join-requests', () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
    );
    fireEvent.click(await screen.findByRole('link', { name: '公會成員' }));
    await waitFor(() => {
      expect(requests).toHaveBeenCalledOnce();
      expect(client.getQueryData(key)).toBeUndefined();
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject({
      my_role: 'OFFICER',
    });

    // 需要會員身分時帳號沒有改變，沿用原連線。其他兩種會重讀身分並重建連線。
    const current = FakeSocket.last;
    expect(current === socket).toBe(code === 'ACCESS_MEMBER_REQUIRED');
    if (current !== socket)
      act(() => {
        current.accept();
      });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    manage();
    update({ my_role: 'MEMBER' });
    act(() => {
      current.emit(
        'guild.member_role_changed',
        { guild_id: id, account_id: member.account.id, role: 'MEMBER' },
        room,
      );
    });
    await waitFor(() => {
      expect(client.getQueryData(key)).toBeUndefined();
    });
  },
);

it('清單先得知降職，降職前送出的公會詳情晚到時不當成復職，之後的通知不再收起房間', async () => {
  const update = serve({ ...first, my_role: 'OFFICER' });
  const { router, client } = await openApp('/guilds');
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  const mine = ['guild', 'mine', member.account.id];
  await waitFor(() => {
    expect(client.getQueryData(mine)).toMatchObject([{ my_role: 'OFFICER' }]);
    expect(client.isFetching()).toBe(0);
  });
  const old = pendingResponse();
  const detail = vi.fn(() => old.promise);
  server.use(http.get(base + homePath, detail, { once: true }));
  act(() => {
    router.history.push(homePath);
  });
  await waitFor(() => {
    expect(detail).toHaveBeenCalledOnce();
  });

  const managed = partyRoom(3, '會內炎魔房', { scope: 'GUILD', guild_id: id });
  const key = ['party', 'detail', managed.id, member.account.id];
  const manage = () => {
    client.setQueryData(key, { ...managed, viewer: { is_manager: true } });
  };
  manage();
  update({ my_role: 'MEMBER' });
  await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
  await waitFor(() => {
    expect(client.getQueryData(key)).toBeUndefined();
  });

  manage();
  old.resolve(HttpResponse.json({ ...first, my_role: 'OFFICER' }));
  await waitFor(() => {
    expect(client.getQueryData(['guild', 'detail', id, member.account.id])).toMatchObject({
      my_role: 'MEMBER',
    });
    expect(client.isFetching()).toBe(0);
  });
  const account = 'account:' + member.account.id;
  const data = { guild_id: id, account_id: member.account.id, role: 'MEMBER' };
  act(() => {
    socket.emit('subscription.revoked', { room: officerRoom }, account);
    socket.emit('guild.member_role_changed', data, room);
    socket.emit('guild.member_role_changed', data, account);
  });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  expect(client.getQueryData(key)).toBeDefined();
});

it('非成員在本人房間收到審核通過時重讀職務，失去會籍後回公開首頁', async () => {
  server.use(
    http.get(base + '/guilds/' + id + '/members', () =>
      HttpResponse.json({ items: [], next_cursor: null }),
    ),
  );
  const { socket, router, update } = await view({ ...first, my_role: null, join_mode: 'APPROVAL' });
  await screen.findByRole('button', { name: '申請加入' });
  update({ my_role: 'MEMBER' });
  const joined = { ...first, my_role: 'MEMBER', joined_at: first.created_at };
  server.use(
    http.get(base + '/me/guilds', () => HttpResponse.json({ items: [joined], next_cursor: null })),
  );
  act(() => {
    socket.emit(
      'guild.join_request.reviewed',
      { guild_id: id, request_id: 'other', status: 'ACCEPTED', reason: null },
      'account:' + member.account.id,
    );
  });
  fireEvent.click(await screen.findByRole('link', { name: '公會成員' }));
  await screen.findByRole('heading', { name: '公會成員' });
  update({ my_role: null });
  server.use(
    http.get(base + '/me/guilds', () => HttpResponse.json({ items: [], next_cursor: null })),
  );
  act(() => {
    socket.emit('guild.member_left', { guild_id: id, account_id: member.account.id }, room);
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/guilds/' + id);
  });
  await screen.findByRole('button', { name: '申請加入' });
});

it.each([
  ['首次', '503'],
  ['首次', '503 倒數'],
  ['首次', '連線中斷'],
  ['首次', '429'],
  ['登出後', '503'],
  ['登出後', '連線中斷'],
  ['登出後', '429'],
])('%s讀取身分遇到%s，重試期間換會員，恢復時只重連一次並接收降職事件', async (stage, failure) => {
  const initial = stage === '首次';
  // 重連後會隨機延後 0 至 5 秒重讀全部資料。延後很短時，重讀身分的請求會用掉下一例只回一次的失敗回應。
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  const limited = failure === '429' || failure === '503 倒數';
  const update = serve(first);
  function failOnce() {
    server.use(
      http.get(
        base + '/me',
        () => {
          if (failure === '連線中斷') return HttpResponse.error();
          if (failure === '503') return problem(503, 'SYSTEM_INTERNAL_ERROR');
          const response =
            failure === '429'
              ? problem(429, 'REQUEST_RATE_LIMITED')
              : problem(503, 'SYSTEM_INTERNAL_ERROR');
          response.headers.set('Retry-After', '60');
          return response;
        },
        { once: true },
      ),
    );
  }
  if (initial) failOnce();
  const { client } = await openApp('/guilds/' + id);
  const prior = initial ? undefined : FakeSocket.last;
  if (prior) {
    await screen.findByRole('link', { name: '公會設定' });
    act(() => {
      prior.accept();
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    failOnce();
  }
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const account = { ...member.account, id: '01a23ecd-c647-7234-ba54-08e800177652' };
  if (!initial)
    act(() => {
      notifySessionChanged();
    });
  if (limited) await screen.findByRole('button', { name: /秒後可重試/ });
  else
    await waitFor(() => {
      expect(client.getQueryState(['identity', 'me'])).toMatchObject({
        fetchFailureCount: 1,
        status: 'pending',
      });
    });
  const anonymous = FakeSocket.last;
  expect(anonymous).not.toBe(prior);
  const opened = FakeSocket.opened.length;
  act(() => {
    anonymous.accept();
  });
  const reread = vi.fn(() => HttpResponse.json({ ...member, account, character: guest.character }));
  server.use(http.get(base + '/me', reread));
  if (limited) {
    await advance(60500);
    expect(reread).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: '重試' }));
  } else await advance(1100);
  await screen.findByRole('link', { name: '公會設定' });
  expect(anonymous.rooms('subscribe')).not.toContain(room);
  await waitFor(() => {
    expect(FakeSocket.last).not.toBe(anonymous);
  });
  const current = FakeSocket.last;
  act(() => {
    current.accept();
  });
  await waitFor(() => {
    expect(current.rooms('subscribe')).toContain(room);
  });
  await screen.findByRole('link', { name: '公會設定' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  update({ my_role: 'OFFICER', name: '清風' });
  act(() => {
    current.emit(
      'guild.member_role_changed',
      { guild_id: id, account_id: account.id, role: 'OFFICER' },
      room,
    );
  });
  await within(screen.getByRole('main')).findByText('清風');
  expect(FakeSocket.opened).toHaveLength(opened + 1);
  expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
});

it('原會員的身分重讀失敗，離開公會房間並移除設定入口', async () => {
  const { client, socket } = await view(first);
  await waitFor(() => {
    expect(socket.rooms('subscribe')).toContain(room);
  });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
  await waitFor(() => {
    expect(socket.rooms('unsubscribe')).toContain(room);
  });
  expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
});

it('沒加入公會時只讀公開資料，不訂閱或顯示設定', async () => {
  const { socket } = await view({ ...first, my_role: null });
  expect(socket.rooms('subscribe')).not.toContain(room);
  expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
});

it.each([true, false])(
  '漏收換人通知時，確認新會員後只在新連線訂閱該會員的公會（匿名連線 %s）',
  async (anonymous) => {
    const { socket, client, update } = await view({ ...first, my_role: null }, anonymous);
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const account = { ...member.account, id: '01a23ecd-c647-7234-ba54-08e800177652' };
    server.use(
      http.get(base + '/me', () =>
        HttpResponse.json({ ...member, account, character: guest.character }),
      ),
    );
    update({ my_role: 'LEADER' });
    await act(() =>
      client.invalidateQueries({
        queryKey: anonymous ? ['identity', 'me'] : ['guild', 'detail', id],
      }),
    );
    await waitFor(() => {
      expect(FakeSocket.last).not.toBe(socket);
    });
    expect(socket.rooms('subscribe')).not.toContain(room);
    const current = FakeSocket.last;
    act(() => {
      current.accept();
    });
    await waitFor(() => {
      expect(current.rooms('subscribe')).toContain(room);
    });
    await screen.findByRole('link', { name: '公會設定' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    update({ my_role: 'OFFICER', name: '月蝕' });
    act(() => {
      current.emit(
        'guild.member_role_changed',
        { guild_id: id, account_id: account.id, role: 'OFFICER' },
        room,
      );
    });
    await within(screen.getByRole('main')).findByText('月蝕');
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
  },
);

it.each([
  'guild.updated',
  'guild.member_joined',
  'guild.member_left',
  'guild.member_role_changed',
  'subscription.revoked',
])('%s 依重讀結果撤下設定入口', async (type) => {
  const { socket, update } = await view(first);
  await screen.findByRole('link', { name: '公會設定' });
  expect(socket.rooms('subscribe')).toContain(room);
  update({ name: '滿月', my_role: 'MEMBER' });
  act(() => {
    socket.emit(
      type,
      { guild_id: id, account_id: member.account.id, role: 'MEMBER', rooms: [room + ':officers'] },
      room,
    );
  });
  await within(screen.getByRole('main')).findByText('滿月');
  expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
});

it('略過其他公會的解散，正在看的公會解散時退回列表並提醒', async () => {
  const { socket, router } = await view(first);
  act(() => {
    socket.emit('guild.disbanded', { guild_id: 'other' }, 'guild:other');
  });
  expect(router.state.location.pathname).toBe('/guilds/' + id);
  act(() => {
    socket.emit('guild.disbanded', { guild_id: id }, room);
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/guilds');
  });
  await screen.findByText('這個公會已解散或不存在。');
});
