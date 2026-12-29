import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { base, guest, member, problem } from '../identity/fixtures';
import { FakeSocket } from '../../mocks/fake-socket';
import { advance, openApp } from '../../mocks/app';
import { notifySessionChanged } from '../../shared/api';
import type { GuildDetail } from './api';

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

it.each([
  ['首次', '503'],
  ['首次', '連線中斷'],
  ['首次', '429'],
  ['登出後', '503'],
  ['登出後', '連線中斷'],
  ['登出後', '429'],
])('%s讀取身分遇到%s，重試期間換會員，恢復時只重連一次並接收降職事件', async (stage, failure) => {
  const initial = stage === '首次';
  const limited = failure === '429';
  const update = serve(first);
  function failOnce() {
    server.use(
      http.get(
        base + '/me',
        () => {
          if (failure === '連線中斷') return HttpResponse.error();
          if (failure === '503') return problem(503, 'SYSTEM_INTERNAL_ERROR');
          const response = problem(429, 'REQUEST_RATE_LIMITED');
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
