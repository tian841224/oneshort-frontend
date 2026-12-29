import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { base, guest, member, pendingResponse, problem } from '../identity/fixtures';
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
    http.get(base + '/me/guilds', () => HttpResponse.json(empty)),
  );
  return (data: Partial<GuildDetail>) => {
    current = { ...current, ...data };
  };
}

async function view(guild: GuildDetail, anonymous = false) {
  const update = serve(guild, anonymous);
  const { router, client } = await openApp('/guilds/' + id);
  await screen.findByText('新月');
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  return { router, client, socket, update };
}

const homePath = '/guilds/' + id;
const memberPath = homePath + '/members';
const officerRoom = room + ':officers';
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
    await screen.findByText('新月');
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

it('非成員在本人房間收到審核通過時重讀職務，失去會籍後回公開首頁', async () => {
  server.use(
    http.get(base + '/guilds/' + id + '/members', () =>
      HttpResponse.json({ items: [], next_cursor: null }),
    ),
  );
  const { socket, router, update } = await view({ ...first, my_role: null, join_mode: 'APPROVAL' });
  await screen.findByRole('button', { name: '申請加入' });
  update({ my_role: 'MEMBER' });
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
    await screen.findByRole('button', { name: '公會設定' });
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
  await screen.findByRole('button', { name: '公會設定' });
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
  await screen.findByRole('button', { name: '公會設定' });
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
  await screen.findByText('清風');
  expect(FakeSocket.opened).toHaveLength(opened + 1);
  expect(screen.queryByRole('button', { name: '公會設定' })).toBeNull();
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
  expect(screen.queryByRole('button', { name: '公會設定' })).toBeNull();
});

it('沒加入公會時只讀公開資料，不訂閱或顯示設定', async () => {
  const { socket } = await view({ ...first, my_role: null });
  expect(socket.rooms('subscribe')).not.toContain(room);
  expect(screen.queryByRole('button', { name: '公會設定' })).toBeNull();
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
    await screen.findByRole('button', { name: '公會設定' });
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
    await screen.findByText('月蝕');
    expect(screen.queryByRole('button', { name: '公會設定' })).toBeNull();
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
  await screen.findByRole('button', { name: '公會設定' });
  expect(socket.rooms('subscribe')).toContain(room);
  update({ name: '滿月', my_role: 'MEMBER' });
  act(() => {
    socket.emit(
      type,
      { guild_id: id, account_id: member.account.id, role: 'MEMBER', rooms: [room + ':officers'] },
      room,
    );
  });
  await screen.findByText('滿月');
  expect(screen.queryByRole('button', { name: '公會設定' })).toBeNull();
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
