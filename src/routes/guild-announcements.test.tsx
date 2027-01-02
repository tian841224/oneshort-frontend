import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../mocks/server';
import { advance, button, openApp, setWidth } from '../mocks/app';
import { reconnect } from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import {
  base,
  guest,
  limited,
  member,
  pendingResponse,
  problem,
  serveMember,
} from '../features/identity/fixtures';
import type { components } from '../contract/openapi.gen';

type Guild = components['schemas']['GuildDetailResponse'];
type Announcement = components['schemas']['GuildAnnouncementResponse'];
const summary = {
  id: '01a23ecd-d6b0-7a12-8256-2496582960b1',
  name: '楓之旅人',
  join_mode: 'OPEN',
  min_level: 0,
  capacity: null,
  description_html: '一起練等',
  member_count: 3,
  icon_version: null,
  created_at: '2026-07-01T08:00:00Z',
  updated_at: '2026-07-01T08:00:00Z',
} satisfies components['schemas']['GuildSummaryResponse'];
const guild: Guild = {
  ...summary,
  my_role: 'MEMBER',
  officers: [],
  created_by: null,
};
const home = '/guilds/' + guild.id;
const path = home + '/announcements';
const url = base + path;
const room = 'guild:' + guild.id;
const first: Announcement = {
  id: '01a23ecd-d6b0-7a12-8256-2496582960b2',
  guild_id: guild.id,
  author_account_id: '01a23ecd-d6b0-7a12-8256-2496582960b3',
  title: '提早集合',
  body_html: '<p>先到<strong>洞口</strong>集合</p>',
  pinned: true,
  created_at: '2026-07-01T16:05:00Z',
  updated_at: '2026-07-02T08:00:00Z',
};
const second: Announcement = {
  ...first,
  id: '01a23ecd-d6b0-7a12-8256-2496582960b4',
  author_account_id: null,
  title: '下週活動',
  body_html: '<p>週五晚上</p>',
  pinned: false,
  created_at: '2026-07-02T16:05:00Z',
};

function page(items: Announcement[]) {
  return HttpResponse.json({
    items,
    next_cursor: null,
  } satisfies components['schemas']['PageGuildAnnouncementResponse']);
}

function serve(role: Guild['my_role'] = 'MEMBER', items = [first, second]) {
  const { state: identity } = serveMember();
  const state = { guild: { ...guild, my_role: role }, items, joinedAt: guild.created_at };
  const read = vi.fn<() => Response | Promise<Response>>(() => page(state.items));
  server.use(
    http.get(base + home, () => {
      const role = state.guild.my_role;
      const officers =
        role === 'LEADER' || role === 'OFFICER'
          ? [
              {
                account_id: member.account.id,
                display_name: null,
                player_code: null,
                role,
                joined_at: state.joinedAt,
              },
            ]
          : [];
      return HttpResponse.json({ ...state.guild, officers } satisfies Guild);
    }),
    http.get(base + '/me/guilds', () =>
      HttpResponse.json({
        items: state.guild.my_role
          ? [{ ...summary, my_role: state.guild.my_role, joined_at: state.joinedAt }]
          : [],
        next_cursor: null,
      } satisfies components['schemas']['PageGuildMyGuildItem']),
    ),
    http.get(base + '/guilds', () => HttpResponse.json({ items: [], next_cursor: null })),
    http.get(url, read),
  );
  return { state, read, identity };
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each([320, 390, 1440])(
  '公會預設顯示完整公告，介紹與成員各自切換，不重複聊天分頁（%i）',
  async (width) => {
    setWidth(width);
    serve();
    const { router } = await openApp(home);
    const tabs = within(await screen.findByRole('navigation', { name: '公會功能' }));
    expect(tabs.getAllByRole('link').map((link) => link.textContent)).toEqual([
      '介紹',
      '公告',
      '隊伍',
      '行事曆',
      '成員',
    ]);
    expect(tabs.getByRole('link', { current: 'page' }).textContent).toBe('公告');
    expect(tabs.queryByText('聊天')).toBeNull();
    expect(screen.queryByText('一起練等')).toBeNull();
    expect(screen.queryByText('主要成員')).toBeNull();
    expect(screen.queryByText('全部公告')).toBeNull();
    const toggle = await screen.findByRole('button', { name: /置頂.*提早集合/ }, { timeout: 4000 });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('洞口').tagName).toBe('STRONG');
    expect(screen.getByText('置頂')).toBeTruthy();
    expect(within(toggle).getByText(/00:05/).closest('time')?.dateTime).toBe(first.created_at);
    expect(document.body.textContent).not.toContain(first.author_account_id);
    expect(screen.queryByRole('button', { name: '公會聊天' })).toBeNull();
    expect(screen.getAllByRole('article').map((node) => node.getAttribute('aria-label'))).toEqual([
      first.title,
      second.title,
    ]);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('洞口')).toBeNull();
    expect(screen.queryByText('週五晚上')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /下週活動/ }));
    expect(screen.getByText('週五晚上')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /^(新增公告|刪除|編輯|置頂|取消置頂)$/ }),
    ).toBeNull();
    expect(router.state.location.pathname).toBe(home);
    fireEvent.click(tabs.getByText('介紹'));
    await screen.findByText('一起練等');
    expect(screen.getByText('主要成員')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.getByRole('link', { name: '公會介紹', current: 'page' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: '公會公告' }));
    await screen.findByText(second.title);
    expect(router.state.location.pathname).toBe(path);
    expect(screen.getByText('洞口')).toBeTruthy();
    expect(screen.queryByText('主要成員')).toBeNull();
  },
);

it('會長在獨立分頁改設定，取消後回公告，直接開設定網址也須驗證權限', async () => {
  const { state } = serve('LEADER');
  const { router } = await openApp(home);
  const links = within(await screen.findByRole('navigation', { name: '公會功能' }));
  expect(links.getAllByRole('link').map((link) => link.textContent)).toEqual([
    '介紹',
    '公告',
    '隊伍',
    '行事曆',
    '成員',
    '設定',
  ]);
  fireEvent.click(links.getByText('設定'));
  const settings = await screen.findByRole('form', { name: '公會設定' });
  expect(screen.getByRole('link', { name: '公會設定', current: 'page' })).toBeTruthy();
  expect(screen.queryByRole('article')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(within(settings).getByRole('button', { name: '取消' }));
  await screen.findByText(first.title);
  state.guild.my_role = 'MEMBER';
  await act(() => router.navigate({ to: '/guilds' }));
  await act(() =>
    router.navigate({
      to: '/guilds/$guildId',
      params: { guildId: guild.id },
      search: { view: 'settings' },
    }),
  );
  await screen.findByText(first.title);
  expect(screen.queryByRole('form', { name: '公會設定' })).toBeNull();
  expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
  expect(router.state.location.search).toEqual({});
});

it.each(['匿名', '訪客', '未加入會員'])(
  '%s即使直接開啟公告網址也只回公開首頁，不讀公告',
  async (who) => {
    const { read } = serve(null);
    if (who !== '未加入會員')
      server.use(
        http.get(base + '/me', () =>
          who === '匿名' ? problem(401, 'ACCESS_SESSION_REQUIRED') : HttpResponse.json(guest),
        ),
      );
    const { router } = await openApp(path);
    await screen.findByRole('heading', { name: '主要成員' });
    expect(router.state.location.pathname).toBe(home);
    expect(screen.queryByText('公會公告')).toBeNull();
    expect(screen.queryByRole('button', { name: '公會聊天' })).toBeNull();
    expect(read).not.toHaveBeenCalled();
  },
);

it('載入、讀取錯誤與空清單各有獨立狀態，重試後顯示最新結果', async () => {
  const { read } = serve('MEMBER', []);
  const delayed = pendingResponse();
  read.mockReturnValueOnce(delayed.promise);
  await openApp(home);
  await screen.findByText('正在讀取公會公告…');
  delayed.resolve(problem(400, 'GUILD_INVALID'));
  fireEvent.click(await screen.findByRole('button', { name: '重試' }));
  expect(await screen.findByText('目前沒有公會公告。')).toBeTruthy();
});

it('讀取限流時公告事件不提早重送，倒數後可手動重試', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const { read } = serve();
  read.mockReturnValueOnce(limited());
  await openApp(home);
  await screen.findByRole('button', { name: /秒後可重試/ });
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
    socket.emit(
      'guild.announcement.created',
      { guild_id: guild.id, announcement_id: first.id },
      room,
    );
  });
  await advance(20000);
  expect(button(/秒後可重試/).disabled).toBe(true);
  expect(read).toHaveBeenCalledOnce();
  await advance(11000);
  fireEvent.click(button('重試'));
  expect(await screen.findByText(first.title)).toBeTruthy();
});

it('已加入者在首頁依公告新增、修改與刪除事件重讀，捨棄還在傳輸的舊版', async () => {
  const { read, state } = serve();
  const delayed = pendingResponse();
  read.mockReturnValueOnce(delayed.promise);
  await openApp(home);
  await waitFor(() => {
    expect(read).toHaveBeenCalledOnce();
  });
  const socket = FakeSocket.last;
  function emit(action: string) {
    act(() => {
      socket.emit(
        'guild.announcement.' + action,
        { guild_id: guild.id, announcement_id: first.id },
        room,
      );
    });
  }
  act(() => {
    socket.accept();
  });
  emit('created');
  await screen.findByText(first.title);
  delayed.resolve(page([second]));
  state.items = [{ ...first, title: '臨時改時間' }, second];
  emit('updated');
  await screen.findByText('臨時改時間');
  state.items = [second];
  emit('deleted');
  await waitFor(() => {
    expect(screen.queryByText('臨時改時間')).toBeNull();
  });
  expect(screen.getByText(second.title)).toBeTruthy();
  expect(screen.getByText('週五晚上')).toBeTruthy();
});

it('手動收合過的公告移到首位時仍維持收合', async () => {
  const { state } = serve();
  const { client } = await openApp(home);
  const toggle = await screen.findByRole('button', { name: /下週活動/ });
  fireEvent.click(toggle);
  expect(screen.getByText('週五晚上')).toBeTruthy();
  fireEvent.click(toggle);
  state.items = [second];
  await act(() => client.invalidateQueries({ queryKey: ['guild'] }));
  await waitFor(() => {
    expect(screen.queryByText(first.title)).toBeNull();
  });
  expect(screen.getByRole('button', { name: /下週活動/ }).getAttribute('aria-expanded')).toBe(
    'false',
  );
  expect(screen.queryByText('週五晚上')).toBeNull();
});

async function click(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

async function manage(role: Guild['my_role'] = 'OFFICER', items = [first, second]) {
  const fixture = serve(role, items);
  const app = await openApp(path);
  await screen.findByRole('article', { name: first.title }, { timeout: 4000 });
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  return { ...app, ...fixture, socket };
}

it.each([first.author_account_id, null])(
  '幹部可以切換他人公告的置頂，二次確認後才能刪除，作者 %s',
  async (author) => {
    const target = { ...first, author_account_id: author };
    const { state, read } = await manage('OFFICER', [target]);
    const pin = vi.fn<(body: unknown) => Response>(() => {
      const updated = { ...target, pinned: false };
      state.items = [updated];
      return HttpResponse.json(updated);
    });
    const deleted = vi.fn(() => {
      state.items = [];
      return new HttpResponse(null, { status: 204 });
    });
    server.use(
      http.patch(url + '/' + first.id, async ({ request }) => pin(await request.json())),
      http.delete(url + '/' + first.id, deleted),
    );
    expect(screen.queryByRole('button', { name: '編輯' })).toBeNull();
    expect(button('新增公告')).toBeTruthy();
    await click('取消置頂');
    await screen.findByRole('button', { name: '置頂' });
    expect(pin).toHaveBeenCalledWith({ pinned: false });
    await click('刪除');
    const dialog = screen.getByRole('dialog', { name: '刪除公告' });
    expect(dialog.textContent).toContain(first.title);
    expect(dialog.textContent).toContain('無法復原');
    fireEvent.click(button('取消'));
    expect(deleted).not.toHaveBeenCalled();
    await click('刪除');
    read.mockClear();
    await click('刪除公告');
    await waitFor(() => {
      expect(deleted).toHaveBeenCalledOnce();
    });
    expect(read).toHaveBeenCalledBefore(deleted);
    await screen.findByText('目前沒有公會公告。');
    expect(deleted).toHaveBeenCalledOnce();
  },
);

function editorTitle() {
  return screen.findByRole<HTMLInputElement>('textbox', { name: '公告標題' }, { timeout: 4000 });
}

it.each(['會長', '幹部'])(
  '%s 可以編輯授權的公告，能單獨更正標題，不覆蓋未改動的內文或置頂',
  async (who) => {
    const target = { ...first, author_account_id: who === '幹部' ? member.account.id : null };
    const { state } = await manage(who === '會長' ? 'LEADER' : 'OFFICER', [target]);
    const patch = vi.fn<(body: unknown) => Response>(() => {
      const updated = { ...target, title: '晚一點集合' };
      state.items = [updated];
      return HttpResponse.json(updated);
    });
    server.use(
      http.patch(url + '/' + first.id, async ({ request }) => patch(await request.json())),
    );
    await click('編輯');
    const title = await editorTitle();
    const content = await screen.findByRole('textbox', { name: '公告內容' });
    expect(content.textContent).toContain('洞口');
    expect(title.value).toBe(first.title);
    expect(button('儲存變更').disabled).toBe(true);
    fireEvent.change(title, { target: { value: '晚一點集合' } });
    await click('儲存變更');
    await screen.findByText('晚一點集合');
    expect(patch).toHaveBeenCalledWith({ title: '晚一點集合' });
  },
);

it.each(['guild.member_left', 'subscription.revoked', '漏收推播'])(
  '首次會籍清單還沒抵達時不開放新增、置頂或刪除，同職務重新入會（%s）再核對',
  async (event) => {
    const { state, read } = serve('OFFICER');
    const list = pendingResponse();
    const mine = vi.fn(async () => (await list.promise).clone());
    const remove = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(http.get(base + '/me/guilds', mine), http.delete(url + '/' + first.id, remove));
    const { client } = await openApp(path);
    act(() => {
      FakeSocket.last.accept();
    });
    const key = ['guild', 'mine', member.account.id];
    try {
      await waitFor(() => {
        expect(client.getQueryData(['guild', 'detail', guild.id, member.account.id])).toMatchObject(
          {
            my_role: 'OFFICER',
            officers: [{ joined_at: state.joinedAt }],
          },
        );
      });
      expect(
        screen.queryByRole('button', { name: /^(新增公告|編輯|置頂|取消置頂|刪除)$/ }),
      ).toBeNull();
      expect(client.getQueryData(key)).toBeUndefined();
      expect(mine).toHaveBeenCalled();
      state.joinedAt = '2026-12-29T12:00:00Z';
      read.mockClear();
      act(() => {
        if (event === 'guild.member_left')
          FakeSocket.last.emit(event, { guild_id: guild.id, account_id: member.account.id }, room);
        else if (event === 'subscription.revoked')
          FakeSocket.last.emit(event, { rooms: [room] }, 'account:' + member.account.id);
        else FakeSocket.last.emit('system.resync');
      });
      await waitFor(() => {
        expect(client.getQueryData(['guild', 'detail', guild.id, member.account.id])).toMatchObject(
          {
            my_role: 'OFFICER',
            officers: [{ joined_at: state.joinedAt }],
          },
        );
      });
      expect(screen.queryByRole('dialog', { name: '刪除公告' })).toBeNull();
    } finally {
      list.resolve(
        HttpResponse.json({
          items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
          next_cursor: null,
        }),
      );
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(client.getQueryData(key)).toMatchObject([{ joined_at: state.joinedAt }]);
      expect(read).toHaveBeenCalled();
      expect(button('刪除').disabled).toBe(false);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  },
);

it.each([true, false])(
  '詳情和第一份清單的入會時間不同，限自動重讀清單一次，核對成功才可管理（%s）',
  async (match) => {
    const { state, read } = serve('OFFICER', [first]);
    const previous = { ...summary, my_role: 'OFFICER', joined_at: '2026-06-15T12:00:00Z' };
    const oldList = () => HttpResponse.json({ items: [previous], next_cursor: null });
    const list = pendingResponse();
    const mine = vi
      .fn(async () => (await list.promise).clone())
      .mockImplementationOnce(() => Promise.resolve(oldList()));
    server.use(http.get(base + '/me/guilds', mine));
    const { client } = await openApp(path);
    try {
      await waitFor(() => {
        expect(mine).toHaveBeenCalledTimes(2);
      });
      expect(read).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: '新增公告' })).toBeNull();
    } finally {
      const current = { ...previous, joined_at: state.joinedAt };
      list.resolve(match ? HttpResponse.json({ items: [current], next_cursor: null }) : oldList());
    }
    if (match) await screen.findByRole('button', { name: '新增公告' });
    else {
      await within(screen.getByRole('main')).findByRole('button', { name: '重試' });
      expect(read).not.toHaveBeenCalled();
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(mine).toHaveBeenCalledTimes(2);
  },
);

it.each([true, false])(
  '漏收推播後詳情先恢復幹部，核對為同一次會籍才恢復刪除確認（%s）',
  async (same) => {
    const { state, client, socket } = await manage('OFFICER', [first]);
    await click('刪除');
    await screen.findByRole('dialog', { name: '刪除公告' });
    const list = pendingResponse();
    const read = vi.fn(async () => (await list.promise).clone());
    const remove = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(http.get(base + '/me/guilds', read), http.delete(url + '/' + first.id, remove));
    if (!same) state.joinedAt = '2026-12-29T12:00:00Z';
    const key = ['guild', 'detail', guild.id, member.account.id];
    const version = client.getQueryState(key)?.dataUpdateCount ?? 0;
    act(() => {
      socket.emit('system.resync');
    });
    try {
      await waitFor(() => {
        expect(read).toHaveBeenCalled();
        expect(client.getQueryState(key)?.dataUpdateCount).toBeGreaterThan(version);
        expect(client.getQueryData(key)).toMatchObject({
          my_role: 'OFFICER',
          officers: [{ joined_at: state.joinedAt }],
        });
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('button', { name: '刪除' })).toBeNull();
    } finally {
      list.resolve(
        HttpResponse.json({
          items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
          next_cursor: null,
        }),
      );
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      if (same) expect(button('刪除公告').disabled).toBe(false);
      else expect(button('刪除').disabled).toBe(false);
    });
    expect(!!screen.queryByRole('dialog', { name: '刪除公告' })).toBe(same);
    expect(remove).not.toHaveBeenCalled();
  },
);

it('同一會籍重連保留公告草稿，重新入會後即使仍是幹部也要關閉舊編輯表單', async () => {
  const own = { ...first, author_account_id: member.account.id };
  const { state, client, read } = await manage('OFFICER', [own]);
  const patch = vi.fn(() => HttpResponse.json(own));
  server.use(http.patch(url + '/' + first.id, patch));
  function ready() {
    return waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(client.getQueryData(['guild', 'mine', member.account.id])).toMatchObject([
        { id: guild.id, joined_at: state.joinedAt, my_role: 'OFFICER' },
      ]);
      expect(client.isFetching()).toBe(0);
      expect(screen.getByText(first.title)).toBeTruthy();
    });
  }
  await ready();
  await click('編輯');
  fireEvent.change(await editorTitle(), { target: { value: '尚未送出的公告' } });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  read.mockClear();
  await reconnect();
  await ready();
  expect((await editorTitle()).value).toBe('尚未送出的公告');
  state.joinedAt = '2026-07-03T08:00:00Z';
  read.mockClear();
  act(() => {
    FakeSocket.last.emit('system.resync');
  });
  await ready();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByDisplayValue('尚未送出的公告')).toBeNull();
  await click('編輯');
  expect((await editorTitle()).value).toBe(first.title);
  expect(patch).not.toHaveBeenCalled();
});

it('同一則公告已改動時保留草稿、停用儲存，重新打開後顯示新版', async () => {
  const { state, socket } = await manage('LEADER');
  await click('編輯');
  const title = await editorTitle();
  fireEvent.change(title, { target: { value: '尚未送出' } });
  const update = vi.fn(() => HttpResponse.json(first));
  server.use(http.patch(url + '/' + first.id, update));
  state.items = [{ ...first, title: '已修改', updated_at: '2026-08-03T12:00:00Z' }];
  act(() => {
    socket.emit(
      'guild.announcement.updated',
      { guild_id: guild.id, announcement_id: first.id },
      room,
    );
  });
  await screen.findByText('已修改');
  expect(screen.getByDisplayValue('尚未送出')).toBeTruthy();
  expect(button('儲存變更').disabled).toBe(true);
  fireEvent.click(button('儲存變更'));
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(button('取消'));
  await click('編輯');
  expect(await screen.findByDisplayValue('已修改')).toBeTruthy();
});

it.each(['更新', '移出清單'])(
  '按下確認前原公告被另位管理者%s，須重新確認且不送出刪除',
  async (reason) => {
    const { state, socket } = await manage();
    const deleted = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(http.delete(url + '/' + first.id, deleted));
    await click('刪除');
    state.items = reason === '更新' ? [{ ...first, title: '已修改' }] : [];
    act(() => {
      socket.emit(
        'guild.announcement.updated',
        { guild_id: guild.id, announcement_id: first.id },
        room,
      );
    });
    await screen.findByText(reason === '更新' ? '已修改' : '目前沒有公會公告。');
    expect(button('刪除公告').disabled).toBe(true);
    fireEvent.click(button('刪除公告'));
    expect(deleted).not.toHaveBeenCalled();
  },
);

it.each(['公會詳情', '公告讀取'])(
  '%s確認失去會籍時，不等已加入清單重讀就移除公會聊天和草稿',
  async (source) => {
    setWidth(1440);
    const { state } = serve();
    const { client } = await openApp(home);
    const panel = within(screen.getByRole('complementary', { name: '社群' }));
    fireEvent.click(await panel.findByRole('button', { name: guild.name }));
    const input = await panel.findByRole('textbox', { name: '傳訊息到公會' });
    fireEvent.change(input, { target: { value: '只有原成員可看的草稿' } });
    expect(panel.getByDisplayValue('只有原成員可看的草稿')).toBeTruthy();
    await screen.findByText('洞口');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const pending = pendingResponse();
    const reread = vi.fn(() => pending.promise);
    server.use(http.get(base + '/me/guilds', reread));
    state.guild.my_role = null;
    if (source === '公告讀取') server.use(http.get(url, () => problem(403, 'GUILD_FORBIDDEN')));
    try {
      await act(() =>
        client.invalidateQueries({
          queryKey: ['guild', source === '公會詳情' ? 'detail' : 'announcements', guild.id],
        }),
      );
      await waitFor(() => {
        expect(screen.queryByText('洞口')).toBeNull();
        expect(panel.queryByRole('button', { name: guild.name })).toBeNull();
        expect(panel.queryByDisplayValue('只有原成員可看的草稿')).toBeNull();
        expect(panel.getByRole('button', { name: '大廳聊天', current: true })).toBeTruthy();
        expect(reread).toHaveBeenCalled();
      });
    } finally {
      pending.resolve(HttpResponse.json({ items: [], next_cursor: null }));
    }
  },
);

it.each(['刪除', '編輯', '置頂'])('漏收公告異動事件，%s前仍重讀並阻擋舊版本', async (operation) => {
  const { state, read } = await manage('LEADER');
  const write = vi.fn(() => HttpResponse.json(first));
  server.use(http.delete(url + '/' + first.id, write), http.patch(url + '/' + first.id, write));
  if (operation === '刪除') await click('刪除');
  if (operation === '編輯') {
    await click('編輯');
    fireEvent.change(await editorTitle(), { target: { value: '尚未送出的標題' } });
  }
  const submit = operation === '刪除' ? '刪除公告' : operation === '編輯' ? '儲存變更' : '取消置頂';
  await waitFor(() => {
    expect(button(submit).disabled).toBe(false);
  });
  read.mockClear();
  state.items = [{ ...first, body_html: '<p>更新了地點</p>', updated_at: '2026-08-03T12:00:00Z' }];
  await click(submit);
  await screen.findByText('這則公告已更新或不在清單中，請關閉後重新確認。');
  expect(read).toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  if (operation === '編輯') expect(screen.getByDisplayValue('尚未送出的標題')).toBeTruthy();
});

it('漏收降職事件，刪除前重讀本人職務，撤下管理功能並保留閱讀權限', async () => {
  const { state } = await manage();
  const write = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(http.delete(url + '/' + first.id, write));
  await click('刪除');
  state.guild.my_role = 'MEMBER';
  await click('刪除公告');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: '新增公告' })).toBeNull();
  });
  expect(await screen.findByText('洞口')).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
});

it('公告寫入成功但回應中斷時，後端將引號轉成實體仍能沿用原文與請求鍵核對', async () => {
  const { state } = await manage('LEADER', [first]);
  const sent: { body: { body_html: string }; key: string | null }[] = [];
  server.use(
    http.patch(url + '/' + first.id, async ({ request }) => {
      const body = (await request.json()) as { body_html: string };
      sent.push({ body, key: request.headers.get('Idempotency-Key') });
      const edited = {
        ...first,
        updated_at: '2026-08-03T12:00:00Z',
        body_html: body.body_html.replaceAll("'", '&#39;').replaceAll('"', '&#34;'),
      };
      state.items = [edited];
      return sent.length === 1 ? HttpResponse.error() : HttpResponse.json(edited);
    }),
  );
  await click('編輯');
  const content = await screen.findByRole('textbox', { name: '公告內容' });
  paste(content, '<p>Let\'s "go"</p>', 'Let\'s "go"');
  await click('儲存變更');
  await waitFor(() => {
    expect(state.items[0]?.body_html).toContain('Let&#39;s &#34;go&#34;');
  });
  await waitFor(() => {
    expect(screen.getByRole('article').textContent).toContain('Let\'s "go"');
  });
  await click('核對結果');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(sent[0]?.key).toBeTruthy();
  expect(sent[0]?.body.body_html).toContain('Let\'s "go"');
  expect(sent).toEqual([sent[0], sent[0]]);
});

it('刪除結果不明而公告已消失，僅手動以相同的鍵核對，不誤判刪除成功', async () => {
  const { state } = await manage();
  const keys: (string | null)[] = [];
  server.use(
    http.delete(url + '/' + first.id, ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      state.items = [];
      return keys.length === 1 ? HttpResponse.error() : new HttpResponse(null, { status: 204 });
    }),
  );
  await click('刪除');
  await click('刪除公告');
  await screen.findByText('目前沒有公會公告。');
  expect(screen.getByRole('dialog', { name: '刪除公告' })).toBeTruthy();
  expect(keys).toHaveLength(1);
  await click('核對結果');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(keys[0]).toBeTruthy();
  expect(keys).toEqual([keys[0], keys[0]]);
});

it('置頂回應缺少資料時不能視為成功，重送只核對原本的置頂值和鍵', async () => {
  const { state } = await manage();
  const sent: { body: unknown; key: string | null }[] = [];
  server.use(
    http.patch(url + '/' + first.id, async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      const changed = { ...first, pinned: false, updated_at: '2026-09-01T12:00:00Z' };
      state.items = [changed];
      return sent.length === 1 ? HttpResponse.json({ id: first.id }) : HttpResponse.json(changed);
    }),
  );
  await click('取消置頂');
  await screen.findByRole('button', { name: '核對結果' });
  await click('核對結果');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(sent[0]?.key).toBeTruthy();
  expect(sent[0]?.body).toEqual({ pinned: false });
  expect(sent).toEqual([sent[0], sent[0]]);
});

async function newAnnouncement() {
  const fixture = serve('OFFICER', []);
  const app = await openApp(path);
  await screen.findByText('目前沒有公會公告。', {}, { timeout: 4000 });
  await click('新增公告');
  const title = await editorTitle();
  const content = await screen.findByRole('textbox', { name: '公告內容' });
  return { ...app, ...fixture, title, content };
}

function paste(content: HTMLElement, html: string, text: string) {
  fireEvent.paste(content, {
    clipboardData: {
      files: [],
      getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? text : ''),
    },
  });
}

it('新增公告只提供六種格式，清理貼上內容並檢查標題、內文，伺服器拒絕後可更正再發布', async () => {
  const { title, content, state } = await newAnnouncement();
  for (const label of ['粗體', '斜體', '底線', '刪除線', '項目清單', '編號清單']) {
    expect(button(label).getAttribute('aria-pressed')).toBe('false');
  }
  expect(button('發布公告').disabled).toBe(true);
  fireEvent.change(title, { target: { value: '🌱'.repeat(129) } });
  expect(screen.getByText(/標題最多 128 字/)).toBeTruthy();
  fireEvent.change(title, { target: { value: '本週團練' } });
  expect(button('發布公告').disabled).toBe(true);
  paste(
    content,
    '<p><strong>集合</strong><img src="https://example.com/a.png"><script>不保留</script></p>',
    '集合',
  );
  await waitFor(() => {
    expect(content.textContent).toBe('集合');
  });
  expect(content.querySelector('img,script')).toBeNull();
  expect(content.querySelector('strong')?.textContent).toBe('集合');
  fireEvent.click(screen.getByRole('checkbox', { name: '置頂公告' }));
  const sent: { body: unknown; key: string | null }[] = [];
  server.use(
    http.post(url, async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      if (sent.length === 1) return problem(400, 'REQUEST_VALIDATION_FAILED', 'title');
      const created = { ...first, title: '週末團練', body_html: '<p><strong>集合</strong></p>' };
      state.items = [created];
      return HttpResponse.json(created, { status: 201 });
    }),
  );
  await click('發布公告');
  await waitFor(() => {
    expect(title.getAttribute('aria-invalid')).toBe('true');
  });
  expect(content.textContent).toBe('集合');
  expect(title.value).toBe('本週團練');
  fireEvent.change(title, { target: { value: '週末團練' } });
  await click('發布公告');
  await screen.findByText('週末團練', {}, { timeout: 4000 });
  expect(sent[0]?.key).toBeTruthy();
  expect(sent[1]?.key).not.toBe(sent[0]?.key);
  expect(sent[1]?.body).toEqual({
    title: '週末團練',
    body_html: '<p><strong>集合</strong></p>',
    pinned: true,
  });
});

it('公告原文超出上限時立即停用發布', async () => {
  const { title, content } = await newAnnouncement();
  fireEvent.change(title, { target: { value: '活動' } });
  paste(content, '', '&'.repeat(4000));
  const error = await screen.findByText(/20000 字/);
  expect(content.getAttribute('aria-invalid')).toBe('true');
  expect(content.getAttribute('aria-describedby')).toBe(error.id);
  expect(button('發布公告').disabled).toBe(true);
});

it('編輯公告途中重讀會籍，先鎖定標題與內文，同次入會確認後繼續編輯', async () => {
  const { client, title, content, state } = await newAnnouncement();
  fireEvent.change(title, { target: { value: '保留草稿' } });
  paste(content, '', '先到洞口');
  const list = pendingResponse();
  server.use(http.get(base + '/me/guilds', () => list.promise));
  try {
    act(() => {
      void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
    });
    await waitFor(() => {
      expect(button('發布公告').disabled).toBe(true);
      expect(title.disabled).toBe(true);
      expect(content.getAttribute('contenteditable')).toBe('false');
    });
  } finally {
    list.resolve(
      HttpResponse.json({
        items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
        next_cursor: null,
      }),
    );
  }
  await waitFor(() => {
    expect(button('發布公告').disabled).toBe(false);
    expect(title.disabled).toBe(false);
    expect(content.getAttribute('contenteditable')).toBe('true');
  });
  expect(title.value).toBe('保留草稿');
  expect(content.textContent).toContain('先到洞口');
});

it('新增結果不明時保留原本的草稿與請求鍵，鎖定輸入並手動核對', async () => {
  const { state, title, content } = await newAnnouncement();
  fireEvent.change(title, { target: { value: '限時活動' } });
  paste(content, '', '八點見');
  const sent: { body: unknown; key: string | null }[] = [];
  const delayed = pendingResponse();
  server.use(
    http.post(url, async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      if (sent.length === 1) return delayed.promise;
      const created = { ...first, title: '限時活動', body_html: '<p>八點見</p>', pinned: false };
      state.items = [created];
      return HttpResponse.json(created, { status: 201 });
    }),
  );
  await click('發布公告');
  expect(button('處理中…').disabled).toBe(true);
  expect(content.getAttribute('contenteditable')).toBe('false');
  delayed.resolve(problem(500, 'SYSTEM_INTERNAL_ERROR'));
  await screen.findByRole('button', { name: '核對結果' });
  expect(title.disabled).toBe(true);
  expect(content.getAttribute('contenteditable')).toBe('false');
  expect(sent).toHaveLength(1);
  await click('核對結果');
  await screen.findByText('限時活動', {}, { timeout: 4000 });
  expect(sent[0]?.key).toBeTruthy();
  expect(sent).toEqual([sent[0], sent[0]]);
});

it.each(['回應缺少欄位', '限流'])(
  '發布後清單正在背景重讀，%s仍保留核對狀態或倒數',
  async (reason) => {
    const { state, client, title, content } = await newAnnouncement();
    fireEvent.change(title, { target: { value: '限時活動' } });
    paste(content, '', '八點見');
    const sent: { body: unknown; key: string | null }[] = [];
    const reply = pendingResponse();
    const list = pendingResponse();
    const read = vi.fn(async () => (await list.promise).clone());
    server.use(
      http.post(url, async ({ request }) => {
        sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
        if (sent.length === 1) return reply.promise;
        const created = { ...first, title: '限時活動', body_html: '<p>八點見</p>', pinned: false };
        state.items = [created];
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    await click('發布公告');
    try {
      await waitFor(() => {
        expect(sent).toHaveLength(1);
      });
      server.use(http.get(base + '/me/guilds', read));
      act(() => {
        void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
      });
      await waitFor(() => {
        expect(read).toHaveBeenCalled();
      });
      reply.resolve(
        reason === '限流' ? limited() : HttpResponse.json({ id: first.id }, { status: 201 }),
      );
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
    } finally {
      reply.resolve(HttpResponse.error());
      list.resolve(
        HttpResponse.json({
          items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
          next_cursor: null,
        }),
      );
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(sent).toHaveLength(1);
    if (reason === '限流') {
      expect(client.getQueryData(['guild', 'write-retry-at'])).toBeGreaterThan(Date.now());
      expect(button(/秒後可重試/).disabled).toBe(true);
      return;
    }
    await screen.findByRole('button', { name: '核對結果' });
    expect(title.disabled).toBe(true);
    expect(content.getAttribute('contenteditable')).toBe('false');
    await click('核對結果');
    await screen.findByText('限時活動');
    expect(sent[0]?.key).toBeTruthy();
    expect(sent).toEqual([sent[0], sent[0]]);
  },
);

it('刪除前核對身分期間開始重讀會籍，不能在清單回覆前送出', async () => {
  const { client, identity, state } = await manage('OFFICER', [first]);
  await click('刪除');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  const checking = pendingResponse();
  const writeCheck = vi.fn(() => checking.promise);
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  const remove = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(
    http.get(base + '/me', () =>
      client.isFetching({ queryKey: ['guild'] }) ? HttpResponse.json(identity.me) : writeCheck(),
    ),
    http.delete(url + '/' + first.id, remove),
  );
  try {
    await click('刪除公告');
    await waitFor(() => {
      expect(writeCheck).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me/guilds', read));
    act(() => {
      void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
    });
    checking.resolve(HttpResponse.json(identity.me));
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(client.isMutating()).toBe(0);
    });
    expect(remove).not.toHaveBeenCalled();
    expect(button('刪除公告').disabled).toBe(true);
  } finally {
    checking.resolve(HttpResponse.json(identity.me));
    list.resolve(
      HttpResponse.json({
        items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
        next_cursor: null,
      }),
    );
  }
  await waitFor(() => {
    expect(button('刪除公告').disabled).toBe(false);
  });
  expect(remove).not.toHaveBeenCalled();
});

it('身分失效或收到公會撤銷時立即移除公告與進行中的刪除，確認離會後回到公開頁', async () => {
  const { state, socket, router } = await manage();
  await click('刪除');
  const detail = pendingResponse();
  server.use(http.get(base + home, () => detail.promise, { once: true }));
  act(() => {
    socket.emit('subscription.revoked', { room_prefixes: [room] }, 'account:' + member.account.id);
  });
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(screen.queryByText('洞口')).toBeNull();
  state.guild = { ...guild, my_role: null };
  detail.resolve(HttpResponse.json(state.guild));
  await screen.findByText('主要成員');
  expect(router.state.location.pathname).toBe(home);
  expect(screen.queryByText('公會公告')).toBeNull();
});

it('被撤下幹部時只收回管理操作，仍能讀取同公會的公告', async () => {
  const { state, socket, router } = await manage();
  await click('刪除');
  state.guild = { ...guild, my_role: 'MEMBER' };
  act(() => {
    socket.emit(
      'subscription.revoked',
      { rooms: [room + ':officers'] },
      'account:' + member.account.id,
    );
  });
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(await screen.findByText('洞口')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /新增公告|取消置頂|刪除/ })).toBeNull();
  expect(router.state.location.pathname).toBe(path);
});

it('舊清單早於升任，新清單再次確認為成員，即使復職也不恢復舊刪除確認', async () => {
  const { state } = serve('OFFICER', [first]);
  const asMember = () =>
    HttpResponse.json({
      items: [{ ...summary, my_role: 'MEMBER', joined_at: state.joinedAt }],
      next_cursor: null,
    });
  server.use(http.get(base + '/me/guilds', asMember));
  const { client } = await openApp(path);
  await screen.findByText('洞口');
  await click('刪除');
  expect(screen.getByRole('dialog', { name: '刪除公告' })).toBeTruthy();
  server.use(
    http.get(base + home, () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
  );
  await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
  const retry = await within(screen.getByRole('main')).findByRole('button', { name: '重試' });
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(retry);
  await screen.findByText('洞口');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button('新增公告').disabled).toBe(false);
});

it('詳情先確認降職，會籍清單回覆前就復職也不能恢復刪除確認', async () => {
  const { socket, state, client } = await manage('OFFICER', [first]);
  await click('刪除');
  expect(screen.getByRole('dialog', { name: '刪除公告' })).toBeTruthy();
  const list = pendingResponse();
  const read = vi.fn(async () => (await list.promise).clone());
  server.use(http.get(base + '/me/guilds', read));
  try {
    state.guild.my_role = 'MEMBER';
    act(() => {
      socket.emit('system.resync');
    });
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(client.getQueryData(['guild', 'detail', guild.id, member.account.id])).toMatchObject({
        my_role: 'MEMBER',
      });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  } finally {
    state.guild.my_role = 'OFFICER';
    list.resolve(
      HttpResponse.json({
        items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
        next_cursor: null,
      }),
    );
  }
  await screen.findByText('洞口');
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button('新增公告').disabled).toBe(false);
});

it.each(['幹部房撤銷', '本人降職', '清單先確認降職'])(
  '%s後重讀失敗，復職時也不恢復上一任的刪除確認',
  async (event) => {
    const { socket, client, state } = await manage('OFFICER', [first]);
    await click('刪除');
    expect(screen.getByRole('dialog', { name: '刪除公告' })).toBeTruthy();
    server.use(
      http.get(base + home, () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    act(() => {
      if (event === '清單先確認降職') {
        state.guild.my_role = 'MEMBER';
        void client.invalidateQueries({ queryKey: ['guild', 'mine'] });
      } else if (event === '幹部房撤銷')
        socket.emit(
          'subscription.revoked',
          { rooms: [room + ':officers'] },
          'account:' + member.account.id,
        );
      else
        socket.emit(
          'guild.member_role_changed',
          { guild_id: guild.id, account_id: member.account.id, role: 'MEMBER' },
          room,
        );
    });
    const retry = await within(screen.getByRole('main')).findByRole('button', { name: '重試' });
    expect(screen.queryByRole('dialog')).toBeNull();
    state.guild.my_role = 'OFFICER';
    fireEvent.click(retry);
    await screen.findByText('洞口');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('新增公告').disabled).toBe(false);
  },
);

it.each(['幹部房撤銷', '本人降職'])(
  '重連後詳情先回覆，清單回覆前收到%s即作廢舊職務',
  async (event) => {
    const { state, socket, client } = await manage('OFFICER', [first]);
    await click('刪除');
    const list = pendingResponse();
    const read = vi.fn(async () => (await list.promise).clone());
    server.use(http.get(base + '/me/guilds', read));
    try {
      act(() => {
        socket.emit('system.resync');
      });
      await waitFor(() => {
        expect(read).toHaveBeenCalled();
        expect(client.getQueryData(['guild', 'detail', guild.id, member.account.id])).toMatchObject(
          { my_role: 'OFFICER' },
        );
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      state.guild.my_role = 'MEMBER';
      act(() => {
        if (event === '幹部房撤銷')
          socket.emit(
            'subscription.revoked',
            { rooms: [room + ':officers'] },
            'account:' + member.account.id,
          );
        else
          socket.emit(
            'guild.member_role_changed',
            { guild_id: guild.id, account_id: member.account.id, role: 'MEMBER' },
            room,
          );
      });
    } finally {
      list.resolve(
        HttpResponse.json({
          items: [{ ...summary, my_role: 'OFFICER', joined_at: state.joinedAt }],
          next_cursor: null,
        }),
      );
    }
    await screen.findByText('洞口');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /新增公告|取消置頂|刪除/ })).toBeNull();
  },
);

it('確認會員期間切換帳號，原帳號的刪除不能送出或在新帳號顯示', async () => {
  const { state, identity } = await manage();
  await click('刪除');
  const deleted = vi.fn(() => new HttpResponse(null, { status: 204 }));
  state.items = [];
  identity.me = {
    ...identity.me,
    account: { ...identity.me.account, id: '01a23ecd-aaaa-7a12-8256-2496582960b8' },
  };
  server.use(http.delete(url + '/' + first.id, deleted));
  await click('刪除公告');
  await screen.findByText('目前沒有公會公告。');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByText('洞口')).toBeNull();
  expect(deleted).not.toHaveBeenCalled();
});
