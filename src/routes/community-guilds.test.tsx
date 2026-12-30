import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import type { components } from '../contract/openapi.gen';
import {
  base,
  limited,
  member,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { advance, button, openApp, setWidth } from '../mocks/app';
import { input, LIMITED, reconnect, reply, send, type } from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import { server } from '../mocks/server';
import { notifySessionChanged } from '../shared/api';
import './-community';

const guild = {
  id: '01a23ecd-c647-7234-ba54-08e800177691',
  name: '楓之旅人',
  description_html: '一起練等',
  icon_version: null,
  join_mode: 'OPEN',
  capacity: null,
  min_level: 0,
  member_count: 2,
  my_role: 'MEMBER',
  created_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-20T10:00:00Z',
  joined_at: '2026-12-20T10:00:00Z',
} satisfies components['schemas']['GuildMyGuildItem'];
const room = 'guild:' + guild.id;
const path = '/guilds/' + guild.id;
const joined = () => HttpResponse.json({ items: [guild], next_cursor: null });
const chats = () => within(screen.getByRole('complementary', { name: '社群' }));

async function visit(
  width: number,
  memberships: () => Response | Promise<Response> = joined,
  route = path,
  role = 'MEMBER',
) {
  setWidth(width);
  const { state } = serveMember();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get(base + path, () =>
      HttpResponse.json({ ...guild, my_role: role, created_by: null, officers: [] }),
    ),
    http.get(base + '/me/guilds', memberships),
  );
  const view = await openApp(route);
  act(() => {
    FakeSocket.last.accept();
  });
  if (route === path) {
    await screen.findByRole('heading', { name: '公會首頁' });
    await screen.findByRole('navigation', { name: '公會功能' });
  }
  return { ...view, me: state.me };
}

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each([false, true])(
  '載入社群面板，只有取得私人會籍時才額外向後端核對帳號（%s）',
  async (hasGuild) => {
    setWidth(1440);
    serveMember();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const me = vi.fn(() => HttpResponse.json(member));
    const mine = vi.fn(() =>
      HttpResponse.json({ items: hasGuild ? [guild] : [], next_cursor: null }),
    );
    server.use(http.get(base + '/me', me), http.get(base + '/me/guilds', mine));
    const { client } = await openApp('/');
    await waitFor(() => {
      expect(mine).toHaveBeenCalledOnce();
      expect(client.isFetching()).toBe(0);
    });
    expect(me).toHaveBeenCalledTimes(hasGuild ? 2 : 1);
    expect(!!chats().queryByRole('button', { name: guild.name })).toBe(hasGuild);
  },
);

it.each([1440, 390])(
  '公會頁沒有聊天捷徑，切換分頁保留原對話，選取聊天室才切換（%i）',
  async (width) => {
    const { router } = await visit(width);
    const main = within(screen.getByRole('main'));
    expect(main.queryByRole('button', { name: '公會聊天' })).toBeNull();
    fireEvent.click(main.getByRole('link', { name: '公會介紹' }));
    await main.findByText('一起練等');
    expect(main.queryByText('公會聊天')).toBeNull();
    if (width < 1024) fireEvent.click(button('聊天'));
    await chats().findByRole('button', { name: guild.name });
    expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
    expect(chats().getByRole('heading', { name: '大廳聊天' }).classList.contains('sr-only')).toBe(
      true,
    );
    fireEvent.click(chats().getByRole('button', { name: guild.name }));
    await chats().findByRole('log', { name: '公會聊天訊息' });
    expect(chats().getByRole('button', { name: guild.name, current: true })).toBeTruthy();
    expect(router.state.location.pathname).toBe(path);
    if (width < 1024) {
      expect(button('聊天').getAttribute('aria-current')).toBe('page');
      type('再帶一份材料');
      fireEvent.click(button('公會'));
      expect(button('公會').getAttribute('aria-current')).toBe('page');
      expect(main.getByRole('link', { name: '公會介紹', current: 'page' })).toBeTruthy();
      expect(main.getByText('一起練等')).toBeTruthy();
      fireEvent.click(button('聊天'));
      expect(input().value).toBe('再帶一份材料');
    }
  },
);

it.each(['重新連線', '重新同步'])(
  '公會頁與公會聊天同時開啟時，%s須先撤下原會籍的公告與所有訂閱',
  async (mode) => {
    const { client } = await visit(1440);
    fireEvent.click(await chats().findByRole('button', { name: guild.name }));
    await screen.findByText('目前沒有公會公告。');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const detail = pendingResponse();
    const mine = pendingResponse();
    const check = vi.fn(async () => (await detail.promise).clone());
    server.use(
      http.get(base + path, check),
      http.get(base + '/me/guilds', async () => (await mine.promise).clone()),
    );
    const initial = FakeSocket.last;
    expect(initial.rooms('subscribe').filter((value) => value === room)).toHaveLength(1);
    const baseline = mode === '重新連線' ? 0 : 1;
    try {
      if (mode === '重新連線') await reconnect();
      else
        act(() => {
          initial.emit('system.resync');
        });
      await waitFor(() => {
        expect(chats().queryByRole('log', { name: '公會聊天訊息' })).toBeNull();
      });
      expect(FakeSocket.last.rooms('subscribe').filter((value) => value === room)).toHaveLength(
        baseline,
      );
      expect(screen.queryByText('目前沒有公會公告。')).toBeNull();
      expect(screen.queryByRole('navigation', { name: '公會功能' })).toBeNull();
      await waitFor(() => {
        expect(check).toHaveBeenCalled();
      });
    } finally {
      detail.resolve(
        HttpResponse.json({ ...guild, created_by: null, officers: [], my_role: null }),
      );
      mine.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    }
    await screen.findByText('一起練等');
    expect(FakeSocket.last.rooms('subscribe').filter((value) => value === room)).toHaveLength(
      baseline,
    );
    expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
  },
);

async function waitForIdentity(sendBeforeCheck = false) {
  const { client, me } = await visit(1440, joined, '/');
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  if (sendBeforeCheck) send('還沒收到確認');
  type('先前的草稿');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  const identity = pendingResponse();
  const mine = pendingResponse();
  const read = vi.fn(async () => (await mine.promise).clone());
  const history = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
  server.use(
    http.get(base + '/me', () => identity.promise, { once: true }),
    http.get(base + '/me/guilds', read),
    http.get(base + path + '/messages', history),
  );
  const prior = FakeSocket.last;
  function expectHidden() {
    expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    expect(chats().queryByRole('textbox', { name: '傳訊息到公會' })).toBeNull();
    expect(chats().getByDisplayValue('先前的草稿').closest('[hidden]')).not.toBeNull();
  }
  async function checkPending() {
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    expectHidden();
    expect(history).not.toHaveBeenCalled();
    expect(prior.rooms('subscribe').filter((value) => value === room)).toHaveLength(1);
  }
  return { client, me, identity, mine, prior, expectHidden, checkPending, read };
}

it.each(['先重連', '先恢復身分', '身分立即恢復'])(
  '跨分頁通知後%s，即使仍是同一帳號也不能沿用原會籍',
  async (order) => {
    const { me, identity, mine, prior, expectHidden, checkPending, read } = await waitForIdentity();
    if (order === '身分立即恢復') identity.resolve(HttpResponse.json(me));
    act(notifySessionChanged);
    await waitFor(() => {
      expect(FakeSocket.last).not.toBe(prior);
      expectHidden();
    });
    if (order === '先重連')
      act(() => {
        FakeSocket.last.accept();
      });
    if (order !== '身分立即恢復') identity.resolve(HttpResponse.json(me));
    try {
      await checkPending();
      expect(FakeSocket.last.rooms('subscribe')).not.toContain(room);
    } finally {
      mine.resolve(order === '先重連' ? emptyPage() : joined());
    }
    if (order === '先重連') {
      await waitFor(() => {
        expect(chats().queryByDisplayValue('先前的草稿')).toBeNull();
      });
    } else {
      await chats().findByRole('button', { name: guild.name, current: true });
      expect(input().value).toBe('先前的草稿');
    }
    expect(read).toHaveBeenCalledOnce();
  },
);

it.each(['立即恢復', '重新核對'])(
  '跨分頁通知後同一會籍與角色%s，限流訊息沿用原編號和期限，並保留新草稿',
  async (timing) => {
    const { identity, mine, me, prior, read } = await waitForIdentity(true);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    reply(LIMITED);
    if (timing === '立即恢復') {
      identity.resolve(HttpResponse.json(me));
      mine.resolve(joined());
    }
    act(notifySessionChanged);
    await waitFor(() => {
      expect(FakeSocket.last).not.toBe(prior);
    });
    act(() => {
      FakeSocket.last.accept();
    });
    if (timing === '重新核對') {
      identity.resolve(HttpResponse.json(me));
      await waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
      });
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
      expect(FakeSocket.last.chats).toHaveLength(0);
      mine.resolve(joined());
    }
    await chats().findByRole('button', { name: guild.name, current: true });
    expect(FakeSocket.last.chats).toHaveLength(0);
    await advance(4500);
    await waitFor(() => {
      expect(FakeSocket.last.chats).toHaveLength(1);
    });
    expect(FakeSocket.last.chats[0]?.client_msg_id).toBe(prior.chats[0]?.client_msg_id);
    expect(input().value).toBe('先前的草稿');
  },
);

it('身分重讀失敗後同帳號重新入會，未收到重連也不恢復原對話或重送', async () => {
  const { client, identity, mine, prior, expectHidden, checkPending, read } =
    await waitForIdentity(true);
  const reread = () => client.invalidateQueries({ queryKey: ['identity', 'me'] });
  identity.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
  await act(reread);
  await waitFor(() => {
    expectHidden();
    expect(prior.rooms('unsubscribe')).toContain(room);
  });
  await act(reread);
  try {
    await checkPending();
    expect(prior.chats).toHaveLength(1);
  } finally {
    const rejoined = { ...guild, joined_at: '2026-12-22T12:00:00Z' };
    mine.resolve(HttpResponse.json({ items: [rejoined], next_cursor: null }));
  }
  await chats().findByRole('button', { name: guild.name });
  expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
  expect(chats().queryByDisplayValue('先前的草稿')).toBeNull();
  fireEvent.click(chats().getByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  expect(input().value).toBe('');
  expect(prior.chats).toHaveLength(1);
  expect(read).toHaveBeenCalledOnce();
});

it('身分自動重試成功但會籍仍未確認時，倒數結束也不能提早重送', async () => {
  const { client, identity, mine, prior, checkPending } = await waitForIdentity(true);
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  reply(LIMITED);
  identity.resolve(problem(503, 'SYSTEM_INTERNAL_ERROR'));
  const refresh = client.invalidateQueries({ queryKey: ['identity', 'me'] });
  try {
    await waitFor(() => {
      expect(client.getQueryState(['identity', 'me'])?.fetchFailureCount).toBe(1);
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
      expect(chats().queryByRole('textbox', { name: '傳訊息到公會' })).toBeNull();
    });
    await advance(4500);
    await refresh;
    expect(prior.chats).toHaveLength(1);
    await checkPending();
  } finally {
    mine.resolve(joined());
  }
  await waitFor(() => {
    expect(prior.chats).toHaveLength(2);
  });
  expect(prior.chats[1]?.client_msg_id).toBe(prior.chats[0]?.client_msg_id);
  expect(input().value).toBe('先前的草稿');
});

function refocus() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

it.each(['同一會籍', '重新入會'])(
  '連線未斷且連續切回前景，確認最後一次身分與會籍前暫停公會頁和自動重送（%s）',
  async (result) => {
    const { client, me } = await visit(1440);
    fireEvent.click(await chats().findByRole('button', { name: guild.name }));
    await chats().findByRole('textbox', { name: '傳訊息到公會' });
    await screen.findByText('目前沒有公會公告。');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const prior = FakeSocket.last;
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    send('即將重送');
    reply(LIMITED);
    type('先前的草稿');
    const identity = pendingResponse();
    const first = pendingResponse();
    const latest = pendingResponse();
    const read = vi.fn(async () => (await latest.promise).clone());
    const previous = vi.fn(() => first.promise);
    server.use(
      http.get(base + '/me', () => identity.promise, { once: true }),
      http.get(base + '/me/guilds', previous, { once: true }),
      http.get(base + '/me/guilds', read),
    );
    function suspended() {
      expect(FakeSocket.last).toBe(prior);
      expect(prior.chats).toHaveLength(1);
      expect(prior.rooms('unsubscribe')).toContain(room);
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
      expect(screen.queryByRole('navigation', { name: '公會功能' })).toBeNull();
      expect(screen.queryByText('目前沒有公會公告。')).toBeNull();
    }
    try {
      refocus();
      await advance(4500);
      suspended();
      identity.resolve(HttpResponse.json(me));
      await waitFor(() => {
        expect(previous).toHaveBeenCalledOnce();
      });
      suspended();
      refocus();
      await waitFor(() => {
        expect(read).toHaveBeenCalled();
      });
      first.resolve(joined());
      await advance(200);
      suspended();
    } finally {
      identity.resolve(HttpResponse.json(me));
      first.resolve(joined());
      const current =
        result === '同一會籍' ? guild : { ...guild, joined_at: '2026-12-29T01:00:00Z' };
      latest.resolve(HttpResponse.json({ items: [current], next_cursor: null }));
    }
    await screen.findByText('目前沒有公會公告。');
    await chats().findByRole('button', { name: guild.name });
    if (result === '同一會籍') {
      await waitFor(() => {
        expect(prior.chats).toHaveLength(2);
      });
      expect(prior.chats[1]?.client_msg_id).toBe(prior.chats[0]?.client_msg_id);
      expect(input().value).toBe('先前的草稿');
    } else {
      expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
      fireEvent.click(chats().getByRole('button', { name: guild.name }));
      await chats().findByRole('textbox', { name: '傳訊息到公會' });
      expect(input().value).toBe('');
      expect(prior.chats).toHaveLength(1);
    }
  },
);

it('會籍與訂閱很快恢復時，公會聊天等隨機延遲結束才補讀一次', async () => {
  const { client } = await visit(1440, joined, '/');
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('log', { name: '公會聊天訊息' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  vi.spyOn(Math, 'random').mockReturnValue(0.8);
  const history = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
  server.use(http.get(base + path + '/messages', history));
  await reconnect();
  await waitFor(() => {
    expect(FakeSocket.last.rooms('subscribe')).toContain(room);
  });
  const subscription = FakeSocket.last.sent.find(
    (frame) => frame.op === 'subscribe' && frame.room === room,
  );
  act(() => {
    FakeSocket.last.receive({ op: 'ack', ref: subscription?.ref });
  });
  await advance(1000);
  expect(history).not.toHaveBeenCalled();
  await advance(4000);
  await waitFor(() => {
    expect(history).toHaveBeenCalledOnce();
  });
});

it('只有公會房間撤銷會移除對話，不等清單重讀完成', async () => {
  await visit(1440);
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('log', { name: '公會聊天訊息' });
  act(() => {
    FakeSocket.last.emit('subscription.revoked', { room: room + ':officers' });
  });
  expect(chats().getByRole('button', { name: guild.name, current: true })).toBeTruthy();
  const pending = pendingResponse();
  server.use(http.get(base + '/me/guilds', () => pending.promise));
  act(() => {
    FakeSocket.last.emit('subscription.revoked', { rooms: [room] });
  });
  await waitFor(() => {
    expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
  });
  expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
  pending.resolve(HttpResponse.json({ items: [], next_cursor: null }));
});

it('重新同步時先隱藏，重驗同一會員仍在公會才恢復對話與草稿', async () => {
  await visit(1440);
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  type('週五集合');
  const pending = pendingResponse();
  server.use(http.get(base + '/me/guilds', () => pending.promise));
  act(() => {
    FakeSocket.last.emit('system.resync');
  });
  await waitFor(() => {
    expect(chats().queryByRole('log', { name: '公會聊天訊息' })).toBeNull();
  });
  expect(chats().getByDisplayValue('週五集合').closest('[hidden]')).not.toBeNull();
  expect(chats().queryByRole('textbox', { name: '傳訊息到公會' })).toBeNull();
  pending.resolve(joined());
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  expect(input().value).toBe('週五集合');
});

it('重連時撤銷其中一個公會，其他公會仍須等重新確認會籍後才顯示', async () => {
  const other = { ...guild, id: '01a23ecd-c647-7234-ba54-08e800177692', name: '月光漫遊' };
  await visit(1440, () => HttpResponse.json({ items: [guild, other], next_cursor: null }));
  fireEvent.click(await chats().findByRole('button', { name: other.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  type('等待確認');
  const pending = pendingResponse();
  const read = vi.fn(async () => (await pending.promise).clone());
  server.use(http.get(base + '/me/guilds', read));
  act(() => {
    FakeSocket.last.emit('system.resync');
  });
  await waitFor(() => {
    expect(read).toHaveBeenCalledOnce();
  });
  act(() => {
    FakeSocket.last.emit('subscription.revoked', { rooms: [room] });
  });
  try {
    await waitFor(() => {
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    });
    expect(chats().queryByRole('log', { name: '公會聊天訊息' })).toBeNull();
    expect(chats().queryByRole('textbox', { name: '傳訊息到公會' })).toBeNull();
  } finally {
    pending.resolve(HttpResponse.json({ items: [other], next_cursor: null }));
  }
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  expect(input().value).toBe('等待確認');
});

it('直接進入成員名單，第一份已加入清單抵達前不能送出離會', async () => {
  const roster = path + '/members';
  const pending = pendingResponse();
  const leave = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(http.get(base + roster, emptyPage), http.delete(base + roster + '/me', leave));
  const { client } = await visit(1440, async () => (await pending.promise).clone(), roster);
  try {
    await waitFor(() => {
      expect(client.getQueryData(['guild', 'detail', guild.id, member.account.id])).toMatchObject({
        my_role: 'MEMBER',
      });
    });
    expect(screen.queryByRole('button', { name: '離開公會' })).toBeNull();
    expect(screen.queryByRole('button', { name: '確認離開' })).toBeNull();
    expect(leave).not.toHaveBeenCalled();
  } finally {
    pending.resolve(joined());
  }
  await screen.findByText('目前沒有成員。');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(button('離開公會').disabled).toBe(false);
  });
  fireEvent.click(button('離開公會'));
  await screen.findByRole('button', { name: '確認離開' });
});

it.each(['guild.member_left', 'subscription.revoked'])(
  '收到 %s 後同職務的詳情先抵達，不能恢復上次會籍的離會確認',
  async (event) => {
    const roster = path + '/members';
    server.use(http.get(base + roster, emptyPage));
    const { client } = await visit(1440, joined, roster);
    await chats().findByRole('button', { name: guild.name });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(button('離開公會').disabled).toBe(false);
    });
    fireEvent.click(button('離開公會'));
    await screen.findByRole('button', { name: '確認離開' });
    const detail = vi.fn(() => HttpResponse.json({ ...guild, created_by: null, officers: [] }));
    const next = pendingResponse();
    const read = vi.fn(async () => (await next.promise).clone());
    server.use(http.get(base + path, detail), http.get(base + '/me/guilds', read));
    try {
      act(() => {
        if (event === 'guild.member_left')
          FakeSocket.last.emit(event, { guild_id: guild.id, account_id: member.account.id }, room);
        else FakeSocket.last.emit(event, { rooms: [room] }, 'account:' + member.account.id);
      });
      await waitFor(() => {
        expect(detail).toHaveBeenCalled();
        expect(read).toHaveBeenCalled();
        expect(client.getQueryState(['guild', 'detail', guild.id, member.account.id])?.status).toBe(
          'success',
        );
      });
      expect(screen.queryByRole('button', { name: '確認離開' })).toBeNull();
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    } finally {
      next.resolve(
        HttpResponse.json({
          items: [{ ...guild, joined_at: '2026-12-29T01:00:00Z' }],
          next_cursor: null,
        }),
      );
    }
    await chats().findByRole('button', { name: guild.name });
    await waitFor(() => {
      expect(button('離開公會').disabled).toBe(false);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  },
);

it('離會成功就移除聊天室，不等推播或已加入清單回應', async () => {
  const roster = path + '/members';
  const empty = () => HttpResponse.json({ items: [], next_cursor: null });
  const leave = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(
    http.get(base + roster, empty),
    http.get(base + '/guilds', empty),
    http.delete(base + roster + '/me', leave),
  );
  const { router } = await visit(1440, joined, roster);
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('log', { name: '公會聊天訊息' });
  const pending = pendingResponse();
  server.use(http.get(base + '/me/guilds', () => pending.promise));
  fireEvent.click(await screen.findByRole('button', { name: '離開公會' }));
  fireEvent.click(await screen.findByRole('button', { name: '確認離開' }));
  try {
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/guilds');
    });
    expect(leave).toHaveBeenCalledOnce();
    expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    expect(chats().queryByRole('log', { name: '公會聊天訊息' })).toBeNull();
    expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
  } finally {
    pending.resolve(empty());
  }
});

it.each(['舊會籍', '新會籍', '已離會'])(
  '背景清單慢於離會成功，立即移除原對話，清單稍後才回覆%s',
  async (result) => {
    const roster = path + '/members';
    const empty = () => HttpResponse.json({ items: [], next_cursor: null });
    const left = pendingResponse();
    const leave = vi.fn(() => left.promise);
    server.use(
      http.get(base + roster, empty),
      http.get(base + '/guilds', empty),
      http.delete(base + roster + '/me', leave),
    );
    const { router, client } = await visit(1440, joined, roster);
    fireEvent.click(await chats().findByRole('button', { name: guild.name }));
    await chats().findByRole('textbox', { name: '傳訊息到公會' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    type('離會前的草稿');
    const pending = pendingResponse();
    const read = vi.fn(async () => (await pending.promise).clone());
    const rejoined = { ...guild, joined_at: '2026-12-22T12:00:00Z' };
    const latest = () =>
      result === '新會籍' ? HttpResponse.json({ items: [rejoined], next_cursor: null }) : empty();
    server.use(http.get(base + '/me/guilds', read));
    try {
      fireEvent.click(button('離開公會'));
      fireEvent.click(button('確認離開'));
      await waitFor(() => {
        expect(leave).toHaveBeenCalledOnce();
      });
      act(() => {
        void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
      });
      await waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
      });
      if (result !== '新會籍') {
        server.use(
          http.get(base + path, () =>
            HttpResponse.json({ ...guild, my_role: null, created_by: null, officers: [] }),
          ),
        );
      }
      left.resolve(new HttpResponse(null, { status: 204 }));
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
        expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
        expect(chats().queryByDisplayValue('離會前的草稿')).toBeNull();
      });
      expect(read).toHaveBeenCalledOnce();
      expect(router.state.location.pathname).toBe(roster);
      expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
    } finally {
      left.resolve(new HttpResponse(null, { status: 204 }));
      server.use(http.get(base + '/me/guilds', latest));
      pending.resolve(result === '舊會籍' ? joined() : latest());
    }
    if (result === '新會籍') {
      await waitFor(() => {
        expect(button('離開公會').disabled).toBe(false);
      });
      expect(router.state.location.pathname).toBe(roster);
      fireEvent.click(await chats().findByRole('button', { name: guild.name }));
      await chats().findByRole('textbox', { name: '傳訊息到公會' });
      expect(input().value).toBe('');
    } else {
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/guilds');
      });
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    }
  },
);

it.each([
  { event: '本公會', same: false },
  { event: '查詢中的本公會', same: false },
  { event: '背景重讀到期後的本公會', same: false },
  { event: '背景重讀到期後的本公會', same: true },
  { event: '進入公會頁後的本公會', same: false },
  { event: '進入公會頁後的本公會', same: true },
  { event: '其他公會', same: false },
  { event: '其他公會', same: true },
])(
  '收到「$event」的審核通知後，背景清單慢於重送期限（同一次入會 $same）',
  async ({ event, same }) => {
    const { client, router } = await visit(1440, joined, '/');
    fireEvent.click(await chats().findByRole('button', { name: guild.name }));
    await chats().findByRole('textbox', { name: '傳訊息到公會' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const socket = FakeSocket.last;
    send('上一筆訊息');
    reply(LIMITED);
    type('繼續編輯');
    const draft = input();
    const list = pendingResponse();
    const read = vi.fn(async () => (await list.promise).clone());
    const prior = pendingResponse();
    const stale = vi.fn(() => prior.promise);
    const navigate = event === '進入公會頁後的本公會';
    const expired = event === '背景重讀到期後的本公會' || navigate;
    const reading = event === '查詢中的本公會' || expired;
    if (reading) {
      server.use(http.get(base + '/me/guilds', stale, { once: true }));
      if (navigate) {
        await act(() => router.navigate({ to: '/guilds/$guildId', params: { guildId: guild.id } }));
      } else {
        act(() => {
          const filter = { queryKey: ['guild', 'mine'] };
          if (expired) void client.refetchQueries(filter);
          else void client.invalidateQueries(filter);
        });
      }
      await waitFor(() => {
        expect(stale).toHaveBeenCalledOnce();
      });
      if (expired) {
        await advance(4500);
        expect(socket.chats).toHaveLength(1);
        expect(client.getQueryState(['guild', 'mine', member.account.id])).toMatchObject({
          isInvalidated: false,
          fetchStatus: 'fetching',
        });
      }
    }
    server.use(http.get(base + '/me/guilds', read));
    try {
      act(() => {
        socket.emit(
          'guild.join_request.reviewed',
          {
            guild_id: event === '其他公會' ? '01a23ecd-c647-7234-ba54-08e800177692' : guild.id,
            request_id: 'accepted',
            status: 'ACCEPTED',
            reason: null,
          },
          'account:' + member.account.id,
        );
      });
      if (reading) {
        await advance(4500);
        prior.resolve(joined());
        await advance(2500);
      }
      await waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
      });
      await advance(4500);
      expect(socket.chats).toHaveLength(1);
      expect(socket.rooms('unsubscribe')).not.toContain(room);
    } finally {
      const next = same ? guild : { ...guild, joined_at: '2026-12-25T12:00:00Z' };
      prior.resolve(joined());
      list.resolve(HttpResponse.json({ items: [next], next_cursor: null }));
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    if (same) {
      await waitFor(() => {
        expect(socket.chats).toHaveLength(2);
      });
      expect(socket.chats[1]?.client_msg_id).toBe(socket.chats[0]?.client_msg_id);
      expect(input()).toBe(draft);
      expect(input().value).toBe('繼續編輯');
    } else {
      await chats().findByRole('button', { name: '大廳聊天', current: true });
      fireEvent.click(await chats().findByRole('button', { name: guild.name }));
      await chats().findByRole('textbox', { name: '傳訊息到公會' });
      expect(input().value).toBe('');
      expect(socket.chats).toHaveLength(1);
    }
  },
);

it('詳情先讀到新會籍，舊的公會訊息和草稿不能在清單核對期間重送或恢復', async () => {
  const officer = { ...guild, my_role: 'OFFICER' as const };
  const current = { ...officer, joined_at: '2026-12-25T12:00:00Z' };
  const { client } = await visit(
    1440,
    () => HttpResponse.json({ items: [officer], next_cursor: null }),
    path,
    'OFFICER',
  );
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  await screen.findByRole('button', { name: '新增公告' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  send('離會前的訊息');
  reply(LIMITED);
  type('離會前的草稿');
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  server.use(
    http.get(base + '/me/guilds', read),
    http.get(base + path, () =>
      HttpResponse.json({
        ...current,
        created_by: null,
        officers: [
          {
            account_id: member.account.id,
            role: current.my_role,
            display_name: null,
            player_code: null,
            joined_at: current.joined_at,
          },
        ],
      }),
    ),
  );
  try {
    await act(() => client.invalidateQueries({ queryKey: ['guild', 'detail', guild.id] }));
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    await advance(4500);
    expect(FakeSocket.last.chats).toHaveLength(1);
    expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    expect(chats().queryByDisplayValue('離會前的草稿')).toBeNull();
    expect(screen.queryByRole('button', { name: '新增公告' })).toBeNull();
  } finally {
    list.resolve(HttpResponse.json({ items: [current], next_cursor: null }));
  }
  await screen.findByRole('button', { name: '新增公告' });
  expect(chats().getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  expect(input().value).toBe('');
  expect(FakeSocket.last.chats).toHaveLength(1);
});

it('解散成功就移除聊天室，不能等重讀會籍或公會事件才清除', async () => {
  const leader = { ...guild, my_role: 'LEADER' as const };
  const { router } = await visit(
    1440,
    () => HttpResponse.json({ items: [leader], next_cursor: null }),
    path,
    'LEADER',
  );
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('log', { name: '公會聊天訊息' });
  const pending = pendingResponse();
  const empty = () => HttpResponse.json({ items: [], next_cursor: null });
  const disband = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(
    http.get(base + '/me/guilds', () => pending.promise),
    http.get(base + '/guilds', empty),
    http.delete(base + path, disband),
  );
  fireEvent.click(screen.getByRole('link', { name: '公會設定' }));
  fireEvent.click(await screen.findByRole('button', { name: '解散公會' }));
  fireEvent.click(button('解散公會'));
  try {
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/guilds');
    });
    expect(disband).toHaveBeenCalledOnce();
    expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
    expect(chats().queryByRole('log', { name: '公會聊天訊息' })).toBeNull();
  } finally {
    pending.resolve(empty());
  }
});

const leader = { ...guild, my_role: 'LEADER' as const };

it.each([true, false])(
  '解散前收到撤銷且詳情重讀失敗，成功後只在原頁返回清單（%s）',
  async (stay) => {
    const { client, router } = await visit(
      1440,
      () => HttpResponse.json({ items: [leader], next_cursor: null }),
      path,
      'LEADER',
    );
    fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
    await screen.findByRole('button', { name: '解散公會' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const pending = pendingResponse();
    const disband = vi.fn(() => pending.promise);
    server.use(http.delete(base + path, disband));
    fireEvent.click(button('解散公會'));
    fireEvent.click(button('解散公會'));
    await waitFor(() => {
      expect(disband).toHaveBeenCalledOnce();
    });
    const empty = () => HttpResponse.json({ items: [], next_cursor: null });
    server.use(
      http.get(base + '/guilds', empty),
      http.get(base + '/me/guilds', empty),
      http.get(base + path, () => problem(400, 'REQUEST_VALIDATION_FAILED')),
    );
    act(() => {
      FakeSocket.last.emit(
        'subscription.revoked',
        { rooms: [room] },
        'account:' + member.account.id,
      );
    });
    await waitFor(() => {
      expect(client.getQueryState(['guild', 'detail', guild.id, member.account.id])?.status).toBe(
        'error',
      );
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    if (!stay) {
      server.use(http.get(base + '/me/applications', empty));
      await act(() => router.navigate({ to: '/me/parties' }));
    }
    pending.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(router.state.location.pathname).toBe(stay ? '/guilds' : '/me/parties');
    });
  },
);
const asLeader = () => HttpResponse.json({ items: [leader], next_cursor: null });
const emptyPage = () => HttpResponse.json({ items: [], next_cursor: null });

function acceptRequest() {
  act(() => {
    FakeSocket.last.emit(
      'guild.join_request.reviewed',
      { guild_id: guild.id, request_id: 'accepted', status: 'ACCEPTED', reason: null },
      'account:' + member.account.id,
    );
  });
}

it('會籍回應核對時已換角色，即使社群面板還沒更新也不重送原角色的訊息', async () => {
  const { client, me } = await visit(1440, joined, '/');
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const socket = FakeSocket.last;
  send('原角色的訊息');
  reply(LIMITED);
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  server.use(http.get(base + '/me/guilds', read));
  acceptRequest();
  await advance(4500);
  expect(read).toHaveBeenCalled();
  expect(socket.chats).toHaveLength(1);
  server.use(http.get(base + '/me', () => HttpResponse.json({ ...me, character: roles.aoi })));
  list.resolve(joined());
  await within(screen.getByRole('banner')).findByText('青嵐');
  await advance(1000);
  expect(socket.chats).toHaveLength(1);
  expect(input().value).toBe('原角色的訊息');
});

it('圖示選擇器已開啟時收到審核通知，必須等同一會籍核對完成才能選取', async () => {
  const { client } = await visit(1440, asLeader, path, 'LEADER');
  fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
  await screen.findByRole('button', { name: '選擇圖示' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  fireEvent.click(button('選擇圖示'));
  const icon = '公會圖示 1';
  expect(button(icon).disabled).toBe(false);
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  server.use(http.get(base + '/me/guilds', read));
  try {
    acceptRequest();
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    expect(button(icon).disabled).toBe(true);
    fireEvent.click(button(icon));
    expect(button('預設盾徽').getAttribute('aria-pressed')).toBe('true');
  } finally {
    list.resolve(asLeader());
  }
  await waitFor(() => {
    expect(button(icon).disabled).toBe(false);
  });
  fireEvent.click(button(icon));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button('選擇圖示'));
  expect(button(icon).getAttribute('aria-pressed')).toBe('true');
});

function waitForGuild() {
  const detail = pendingResponse();
  const read = vi.fn(async () => (await detail.promise).clone());
  server.use(http.get(base + path, read));
  return {
    read,
    finish(role: string | null) {
      detail.resolve(
        HttpResponse.json({ ...guild, my_role: role, created_by: null, officers: [] }),
      );
    },
  };
}

it.each([
  { change: '離會', previous: asLeader, gone: true },
  { change: '降職', previous: asLeader, gone: false },
  { change: '上次清單早於晉升，之後又降職', previous: joined, gone: false },
])(
  '讀取另一個公會的審核結果時，完整會籍清單已證實$change，詳情還在讀取也不能沿用舊權限',
  async ({ previous, gone }) => {
    server.use(
      http.get(base + path + '/members', emptyPage),
      http.get(base + path + '/join-requests', emptyPage),
    );
    const { client } = await visit(1440, previous, path + '/members', 'LEADER');
    await screen.findByRole('heading', { name: '入會審核' });
    fireEvent.click(await chats().findByRole('button', { name: guild.name }));
    await chats().findByRole('textbox', { name: '傳訊息到公會' });
    type('同會籍草稿');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const detail = waitForGuild();
    const mine = vi.fn(gone ? emptyPage : joined);
    server.use(http.get(base + '/me/guilds', mine));
    try {
      act(() => {
        FakeSocket.last.emit(
          'guild.join_request.reviewed',
          {
            guild_id: '01a23ecd-c647-7234-ba54-08e800177692',
            request_id: 'other',
            status: 'ACCEPTED',
            reason: null,
          },
          'account:' + member.account.id,
        );
      });
      await waitFor(() => {
        expect(mine).toHaveBeenCalled();
        expect(screen.queryByRole('heading', { name: '入會審核' })).toBeNull();
        expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
        expect(FakeSocket.last.rooms('unsubscribe')).toContain(room + ':officers');
        expect(detail.read).toHaveBeenCalled();
      });
      if (gone) {
        expect(FakeSocket.last.rooms('unsubscribe')).toContain(room);
        expect(chats().queryByDisplayValue('同會籍草稿')).toBeNull();
      } else {
        expect(chats().getByDisplayValue('同會籍草稿')).toBeTruthy();
        expect(chats().getByRole('button', { name: guild.name, current: true })).toBeTruthy();
        expect(FakeSocket.last.rooms('unsubscribe')).not.toContain(room);
      }
    } finally {
      detail.finish(gone ? null : 'MEMBER');
    }
  },
);

it.each([false, true])(
  '連續更新公會後確認解散，只有新的會籍查詢才中斷操作（另有新查詢 %s）',
  async (newRead) => {
    const { client, me } = await visit(1440, asLeader, path, 'LEADER');
    fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
    await screen.findByRole('button', { name: '解散公會' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const disband = vi.fn(() => {
      server.use(http.get(base + '/me/guilds', emptyPage));
      return new HttpResponse(null, { status: 204 });
    });
    server.use(http.delete(base + path, disband), http.get(base + '/guilds', emptyPage));
    for (const name of ['改名一次', '改名兩次']) {
      server.use(
        http.get(base + path, () =>
          HttpResponse.json({ ...guild, name, my_role: 'LEADER', created_by: null, officers: [] }),
        ),
      );
      act(() => {
        FakeSocket.last.emit('guild.updated', { guild_id: guild.id }, room);
      });
      await screen.findByRole('heading', { name });
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
        expect(button('解散公會').disabled).toBe(false);
      });
    }
    fireEvent.click(button('解散公會'));
    expect(within(screen.getByRole('dialog')).getByText('改名兩次')).toBeTruthy();
    const check = pendingResponse();
    const confirm = vi.fn(() => check.promise);
    server.use(http.get(base + '/me', confirm, { once: true }));
    fireEvent.click(button('解散公會'));
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledOnce();
    });
    await advance(2500);
    if (newRead) {
      act(() => {
        FakeSocket.last.emit(
          'guild.join_request.reviewed',
          {
            guild_id: '01a23ecd-c647-7234-ba54-08e800177692',
            request_id: 'accepted',
            status: 'ACCEPTED',
            reason: null,
          },
          'account:' + member.account.id,
        );
      });
    }
    expect(disband).not.toHaveBeenCalled();
    check.resolve(HttpResponse.json(me));
    if (newRead) {
      await screen.findByText('公會資料已變更，請重新確認。');
      await waitFor(() => {
        expect(button('解散公會').disabled).toBe(false);
      });
      expect(disband).not.toHaveBeenCalled();
      fireEvent.click(button('解散公會'));
    }
    await waitFor(() => {
      expect(disband).toHaveBeenCalledOnce();
    });
    await screen.findByRole('heading', { name: '公會' });
  },
);

it('背景重讀時解散回覆找不到公會，立即撤下舊會籍且延遲清單不得恢復原對話', async () => {
  const { client } = await visit(1440, asLeader, path, 'LEADER');
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  type('失效的草稿');
  fireEvent.click(screen.getByRole('link', { name: '公會設定' }));
  await screen.findByRole('button', { name: '解散公會' });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  const reply = pendingResponse();
  const disband = vi.fn(() => reply.promise);
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  const detail = waitForGuild();
  server.use(http.delete(base + path, disband), http.get(base + '/me/guilds', read));
  try {
    fireEvent.click(button('解散公會'));
    fireEvent.click(button('解散公會'));
    await waitFor(() => {
      expect(disband).toHaveBeenCalledOnce();
    });
    act(() => {
      void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
    });
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    reply.resolve(problem(404, 'GUILD_NOT_FOUND'));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([]);
      expect(detail.read).toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
      expect(FakeSocket.last.rooms('unsubscribe')).toContain(room);
    });
    expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(1);
    expect(read).toHaveBeenCalledOnce();
    list.resolve(asLeader());
    await waitFor(() => {
      expect(client.isFetching({ queryKey: ['guild', 'mine'] })).toBe(0);
    });
    expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([]);
    expect(chats().queryByDisplayValue('失效的草稿')).toBeNull();
  } finally {
    reply.resolve(problem(404, 'GUILD_NOT_FOUND'));
    list.resolve(emptyPage());
    detail.finish(null);
  }
});

it.each(['公告', '入會審核', '解散請求'])(
  '%s收到找不到公會時，詳情與清單都延遲仍立即取消公會頁和聊天室',
  async (source) => {
    const requests = source === '入會審核';
    const writing = source === '解散請求';
    server.use(
      http.get(base + path + '/members', emptyPage),
      http.get(base + path + '/join-requests', emptyPage),
    );
    const { client } = await visit(1440, asLeader, requests ? path + '/members' : path, 'LEADER');
    if (requests) await screen.findByRole('heading', { name: '入會審核' });
    else await screen.findByText('目前沒有公會公告。');
    fireEvent.click(await chats().findByRole('button', { name: guild.name }));
    await chats().findByRole('textbox', { name: '傳訊息到公會' });
    type('失去資格');
    if (writing) {
      fireEvent.click(screen.getByRole('link', { name: '公會設定' }));
      fireEvent.click(await screen.findByRole('button', { name: '解散公會' }));
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const detail = waitForGuild();
    const list = pendingResponse();
    const mine = vi.fn(async () => (await list.promise).clone());
    const gone = vi.fn(() => problem(404, 'GUILD_NOT_FOUND'));
    server.use(
      http.get(base + '/me/guilds', mine),
      http.get(base + path + (requests ? '/join-requests' : '/announcements'), gone),
      http.delete(base + path, gone),
    );
    try {
      if (writing) fireEvent.click(button('解散公會'));
      else
        await act(() =>
          client.invalidateQueries({
            queryKey: ['guild', requests ? 'requests' : 'announcements', guild.id],
          }),
        );
      await waitFor(() => {
        expect(gone).toHaveBeenCalled();
        expect(mine).toHaveBeenCalled();
        expect(detail.read).toHaveBeenCalled();
        expect(chats().queryByDisplayValue('失去資格')).toBeNull();
        expect(chats().queryByRole('button', { name: guild.name })).toBeNull();
        expect(screen.queryByRole('navigation', { name: '公會功能' })).toBeNull();
        expect(FakeSocket.last.rooms('unsubscribe')).toContain(room);
      });
    } finally {
      detail.finish(null);
      list.resolve(emptyPage());
    }
  },
);

it('重連遇到會籍限流時可在聊天倒數後重試，同一會籍恢復原草稿', async () => {
  const { client } = await visit(1440, joined, '/');
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  type('核對後恢復');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const retry = vi.fn(joined);
  server.use(
    http.get(base + '/me/guilds', () => limited(), { once: true }),
    http.get(base + '/me/guilds', retry),
  );
  await reconnect();
  await chats().findByText('無法取得已加入的公會。');
  const blocked = await chats().findByRole('button', { name: /秒後可重試/ });
  expect(blocked.matches(':disabled')).toBe(true);
  expect(chats().queryByRole('textbox', { name: '傳訊息到公會' })).toBeNull();
  fireEvent.click(blocked);
  await advance(31000);
  expect(retry).not.toHaveBeenCalled();
  fireEvent.click(await chats().findByRole('button', { name: '重試' }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  expect(input().value).toBe('核對後恢復');
  expect(retry).toHaveBeenCalledOnce();
  expect(chats().queryByText('無法取得已加入的公會。')).toBeNull();
});

it('重讀後同名公會的入會時間已改變，原草稿與選取狀態不移交給新會籍', async () => {
  const { client } = await visit(1440, joined, '/');
  fireEvent.click(await chats().findByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  type('離會前的草稿');
  const rejoined = { ...guild, joined_at: '2026-12-22T12:00:00Z' };
  server.use(
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({ items: [rejoined], next_cursor: null }),
    ),
  );
  await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
  await chats().findByRole('button', { name: '大廳聊天', current: true });
  expect(chats().queryByDisplayValue('離會前的草稿')).toBeNull();
  fireEvent.click(chats().getByRole('button', { name: guild.name }));
  await chats().findByRole('textbox', { name: '傳訊息到公會' });
  expect(input().value).toBe('');
});
