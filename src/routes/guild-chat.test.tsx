import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../mocks/server';
import { IdentityProvider } from '../features/identity';
import { base, pendingResponse, problem, roles, serveMember } from '../features/identity/fixtures';
import { ChatPanel } from '../features/messaging';
import { said } from '../features/messaging/fixtures';
import { advance, button, setWidth } from '../mocks/app';
import { accept, input, LIMITED, log, receive, reconnect, reply, send, type } from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import { createQueryClient, notifySessionChanged } from '../shared/api';
import { useRealtimeConnection } from '../shared/realtime';

const maple = {
  id: '01a23ecd-3333-7000-8000-000000000001',
  title: '楓之旅人',
  joinedAt: '2026-12-20T12:00:00Z',
};
const snow = {
  id: '01a23ecd-3333-7000-8000-000000000002',
  title: '雪境',
  joinedAt: '2026-12-21T12:00:00Z',
};
const rejoined = { ...maple, joinedAt: '2026-12-24T12:50:00Z' };
const room = 'guild:' + maple.id;
const url = base + '/guilds/' + maple.id + '/messages';
const choose = (name: string | RegExp) => fireEvent.click(button(name));

function expectResent(previous: (typeof FakeSocket.last.chats)[number] | undefined) {
  const [next] = FakeSocket.last.chats;
  expect(next?.ref).toMatch(/^\d+$/);
  expect(FakeSocket.last.chats).toEqual([{ ...previous, ref: next?.ref }]);
}

function post(id: number, body_html = '第' + String(id) + '則') {
  const { message_id, created_at, sender } = said(id, '');
  return { message_id, created_at, sender, body_html };
}

function page(first: number, last: number, next_cursor: string | null = null) {
  const items = Array.from({ length: last - first + 1 }, (_, i) => post(first + i));
  return HttpResponse.json({ items, next_cursor });
}

type Props = ComponentProps<typeof ChatPanel>;

function ConnectedPanel(props: Props) {
  useRealtimeConnection();
  return (
    <IdentityProvider>
      <ChatPanel {...props} />
    </IdentityProvider>
  );
}

function open(options: Partial<Props> = {}) {
  const client = createQueryClient();
  const { state } = serveMember();
  const lost = vi.fn();
  const props = {
    me: state.me,
    own: state.items,
    account: state.me.account.id,
    parties: [],
    openedParty: undefined,
    visible: true,
    tab: null,
    guilds: [maple],
    guildsConfirmed: true,
    onGuildAccessLost: lost,
    ...options,
  };
  const panel = () => (
    <QueryClientProvider client={client}>
      <ConnectedPanel {...props} />
    </QueryClientProvider>
  );
  const view = render(panel());
  act(() => {
    FakeSocket.last.accept();
  });
  function update(changes: Partial<Props>) {
    Object.assign(props, changes);
    view.rerender(panel());
  }
  return { update, lost, me: state.me, client };
}

function visitMaple() {
  const view = open();
  choose(maple.title);
  return view;
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    now: new Date('2026-12-24T12:50:00Z'),
  });
  server.use(
    http.get(base + '/guilds/:id/messages', () => page(1, 1)),
    http.get(base + '/lobby/messages', () =>
      HttpResponse.json({ items: [said(1, '大廳訊息')], next_cursor: null }),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  setWidth(1024);
});

describe('公會聊天室', () => {
  it('大廳與公會的名稱只在選單顯示。保留可及標題，以日期線分隔訊息', async () => {
    open();
    await screen.findByText('大廳訊息');
    expect(screen.getByRole('heading', { name: '大廳聊天' }).classList.contains('sr-only')).toBe(
      true,
    );
    expect(within(log()).getAllByRole('separator', { name: '今天' })).toHaveLength(1);
    choose(maple.title);
    await screen.findByRole('log', { name: '公會聊天訊息' });
    expect(screen.getByRole('heading', { name: maple.title }).classList.contains('sr-only')).toBe(
      true,
    );
    expect(within(log()).getAllByText('今天')).toHaveLength(1);
    expect(input().placeholder).toBe('傳訊息到楓之旅人…');
  });

  it('從聊天室清單切換公會與同編號的隊伍，切換版面後仍保留各自的草稿', async () => {
    const { update } = open({
      guilds: [maple, snow],
      parties: [{ id: maple.id, title: '遠征隊' }],
    });
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    expect(FakeSocket.last.rooms('subscribe')).toEqual(
      expect.arrayContaining([room, 'guild:' + snow.id, 'party:' + maple.id + ':chat', 'lobby']),
    );
    type('大廳草稿');
    choose('遠征隊');
    type('隊伍草稿');
    choose(maple.title);
    await screen.findByRole('textbox', { name: '傳訊息到公會' });
    type('公會草稿');
    choose(snow.title);
    expect(input().value).toBe('');
    type('雪境草稿');
    update({ guilds: [maple, snow] });
    expect(input().value).toBe('雪境草稿');
    setWidth(390);
    choose(maple.title);
    expect(input().value).toBe('公會草稿');
    choose('遠征隊');
    expect(input().value).toBe('隊伍草稿');
    choose('大廳聊天');
    expect(input().value).toBe('大廳草稿');
  });

  it('公會訊息只顯示經過清洗的 HTML，不能 tag 作者或用未清洗的內文建立連結', async () => {
    server.use(
      http.get(url, () =>
        HttpResponse.json({
          items: [
            post(1, '<strong>集合</strong><img src=x onerror=alert(1)><script>alert(1)</script>'),
          ],
          next_cursor: null,
        }),
      ),
    );
    visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    expect((await within(log()).findByText('集合')).tagName).toBe('STRONG');
    expect(log().querySelector('img,script')).toBeNull();
    expect(within(log()).queryByRole('button', { name: /tag/ })).toBeNull();
    fireEvent.click(within(log()).getByText('白桃氣泡'));
    expect(input().value).toBe('');
    receive({ ...post(2, '<a href="javascript:alert(1)">連結</a>'), mention: null }, room);
    await within(log()).findByText('連結');
    expect(log().querySelector('[href^="javascript:"]')).toBeNull();
  });

  it('送出純文字含換行時只傳 body_html，保留角色與原文。即時事件及確認先後抵達仍只有一則', async () => {
    visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('第一行 <b>\n& 第二行');
    const first = FakeSocket.last.chats[0];
    expect(first?.ref).toMatch(/^\d+$/);
    expect(first?.client_msg_id).toMatch(/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/);
    expect(first).toEqual({
      op: 'chat.send',
      ref: first?.ref,
      room,
      client_msg_id: first?.client_msg_id,
      sender_character_id: roles.hoshino.id,
      body_html: '第一行 &lt;b&gt;<br>&amp; 第二行',
    });
    expect(within(log()).getByText('傳送中')).toBeTruthy();
    receive(
      { ...post(2, '第一行 &lt;b&gt;<br>&amp; 第二行'), sender: roles.hoshino, mention: null },
      room,
    );
    await waitFor(() => {
      expect(within(log()).queryByText('傳送中')).toBeNull();
    });
    accept(2);
    expect(log().textContent.match(/第一行/g)).toHaveLength(1);
    send('第三行');
    accept(3);
    receive({ ...post(3, '<strong>第三行</strong>'), sender: roles.hoshino, mention: null }, room);
    await waitFor(() => {
      expect(within(log()).getByText('第三行').tagName).toBe('STRONG');
    });
    expect(log().textContent.match(/第三行/g)).toHaveLength(1);
  });

  it('公會發言阻擋空白、NUL、超過長度的可見文字與轉換後過長的原文，保留草稿', async () => {
    visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    for (const draft of ['  \n  ', '不行\0', '字'.repeat(10001), '&'.repeat(4001)]) {
      send(draft);
      expect(input().value).toBe(draft);
      expect(FakeSocket.last.chats).toHaveLength(0);
    }
    expect(screen.getByRole('alert').textContent).toContain('20000');
    send('人'.repeat(10000));
    expect(FakeSocket.last.chats).toHaveLength(1);
  });

  it('公會送出失敗時保留原文與之後打的草稿，不影響大廳', async () => {
    visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('集合\n<一團>');
    type('接著');
    choose('大廳聊天');
    reply({ op: 'error', code: 'REQUEST_VALIDATION_FAILED', message: '' });
    expect(input().value).toBe('');
    choose(maple.title);
    expect(input().value).toBe('集合\n<一團> 接著');
    expect(screen.getByRole('alert').textContent).toContain('格式');
  });

  it('往上捲時以游標載入更早的訊息，合併頁面接縫與載入期間的事件，不把舊訊息算成未讀', async () => {
    const older = pendingResponse();
    const read = vi.fn((cursor: string | null) =>
      cursor ? older.promise : page(21, 40, '上一頁'),
    );
    server.use(
      http.get(url, ({ request }) => read(new URL(request.url).searchParams.get('cursor'))),
    );
    visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    await within(log()).findByText('第40則');
    expect(read.mock.calls).toEqual([[null]]);
    fireEvent.scroll(log(), { target: { scrollTop: 0 } });
    await waitFor(() => {
      expect(read).toHaveBeenCalledWith('上一頁');
    });
    choose('大廳聊天');
    receive({ ...post(41), mention: null }, room);
    older.resolve(page(1, 21));
    await waitFor(() => {
      expect(button(/楓之旅人，1 則未讀/)).toBeTruthy();
    });
    choose(/楓之旅人/);
    await within(log()).findByText('第1則');
    expect(within(log()).getAllByText('第21則')).toHaveLength(1);
    expect(within(log()).getAllByText('第41則')).toHaveLength(1);
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(41);
  });

  it('重查時跨越兩頁才接到先前資料，保留原本的歷史與讀取期間抵達的訊息', async () => {
    let latest = 20;
    const more = pendingResponse();
    const read = vi.fn((cursor: string | null) => {
      if (latest === 20) return page(1, 20);
      if (cursor === '20') return more.promise;
      return cursor === '40' ? page(21, 40, '20') : page(41, 60, '40');
    });
    server.use(
      http.get(url, ({ request }) => read(new URL(request.url).searchParams.get('cursor'))),
    );
    const { update } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    await within(log()).findByText('第20則');
    latest = 60;
    update({ guildsConfirmed: false });
    await reconnect();
    update({ guildsConfirmed: true });
    await advance(5000);
    await waitFor(() => {
      expect(read).toHaveBeenCalledWith('20');
    });
    receive({ ...post(61), mention: null }, room);
    more.resolve(page(1, 20));
    await waitFor(() => {
      expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(61);
    });
    expect(log().textContent).toMatch(/第1則.*第20則.*第21則.*第40則.*第41則.*第60則.*第61則/);
  });

  it.each([
    ['翻頁先完成', 60],
    ['重讀先完成', 60],
    ['翻頁先完成', 61],
    ['重讀先完成', 61],
  ] as const)('角色更新與翻頁重疊，%s時仍能從第 %i 則讀到最早一則', async (order, last) => {
    const earlier = pendingResponse();
    const refresh = pendingResponse();
    const read = vi.fn((cursor: string | null) => {
      if (cursor === '40') return earlier.promise.then((response) => response.clone());
      if (cursor === '41') return page(22, 41, '21');
      if (cursor === '20') return page(1, 20);
      return refresh.promise;
    });
    read.mockReturnValueOnce(page(41, 60, '40'));
    server.use(
      http.get(url, ({ request }) => read(new URL(request.url).searchParams.get('cursor'))),
    );
    const { me } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    await within(log()).findByText('第60則');
    choose('載入較早的訊息');
    await waitFor(() => {
      expect(read).toHaveBeenCalledWith('40');
    });
    const sender = { ...post(60).sender, name: '改名的白桃' };
    act(() => {
      FakeSocket.last.emit(
        'character.updated',
        { character_id: sender.id },
        'account:' + me.account.id,
      );
    });
    await waitFor(() => {
      expect(read.mock.calls).toEqual([[null], ['40'], [null]]);
    });
    const finishPage = async () => {
      earlier.resolve(page(21, 40, '20'));
      await within(log()).findByText('第21則');
    };
    const finishRefresh = async () => {
      const items = Array.from({ length: 20 }, (_, i) => ({ ...post(last - 19 + i), sender }));
      refresh.resolve(HttpResponse.json({ items, next_cursor: String(last - 20) }));
      await within(log()).findAllByText(sender.name);
    };
    if (order === '翻頁先完成') {
      await finishPage();
      await finishRefresh();
    } else {
      await finishRefresh();
      await finishPage();
    }
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(last - 20);
    choose('載入較早的訊息');
    await waitFor(() => {
      expect(read).toHaveBeenLastCalledWith('20');
    });
    await within(log()).findByText('第1則');
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(last);
    expect(screen.queryByRole('button', { name: '載入較早的訊息' })).toBeNull();
  });

  it('分頁讀取失敗可重試，已確認的訊息仍顯示', async () => {
    const read = vi
      .fn<() => Response>()
      .mockReturnValueOnce(page(21, 40, '20'))
      .mockReturnValueOnce(problem(400, 'REQUEST_VALIDATION_FAILED'))
      .mockReturnValueOnce(page(1, 20));
    server.use(http.get(url, () => read()));
    visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    await within(log()).findByText('第40則');
    choose('載入較早的訊息');
    await screen.findByRole('alert');
    expect(within(log()).getByText('第40則')).toBeTruthy();
    choose('重試');
    await within(log()).findByText('第1則');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(40);
  });

  it('分頁失敗後調整閱讀位置再重試，錯誤區塊改變高度也不移走正在看的訊息', async () => {
    const resize = new Map<Element, () => void>();
    vi.spyOn(window, 'ResizeObserver').mockImplementation(
      class implements ResizeObserver {
        private readonly notify: () => void;
        constructor(callback: ResizeObserverCallback) {
          this.notify = () => {
            callback([], this);
          };
        }
        observe(element: Element) {
          resize.set(element, this.notify);
        }
        unobserve(element: Element) {
          resize.delete(element);
        }
        disconnect() {
          for (const [element, callback] of resize) {
            if (callback === this.notify) this.unobserve(element);
          }
        }
      },
    );
    const older = pendingResponse();
    const read = vi
      .fn<() => Response | Promise<Response>>()
      .mockReturnValueOnce(page(21, 40, '20'))
      .mockReturnValueOnce(problem(400, 'REQUEST_VALIDATION_FAILED'))
      .mockReturnValueOnce(older.promise);
    server.use(http.get(url, () => read()));
    visitMaple();
    const box = await screen.findByRole('log', { name: '公會聊天訊息' });
    const anchor = (await within(box).findByText('第21則')).closest('li');
    let top = 80;
    Object.defineProperty(box, 'clientHeight', { value: 400 });
    Object.defineProperty(box, 'scrollHeight', { value: 1200 });
    Object.defineProperty(anchor, 'offsetTop', { get: () => top });
    fireEvent.scroll(box, { target: { scrollTop: 0 } });
    await screen.findByRole('alert');
    const changed = resize.get(box);
    if (!changed) throw new Error('訊息清單沒有監聽尺寸變更');
    act(changed);
    fireEvent.scroll(box, { target: { scrollTop: 32 } });
    choose('重試');
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    act(changed);
    top += 500;
    older.resolve(page(1, 20));
    await within(box).findByText('第1則');
    expect(box.scrollTop).toBe(532);
  });

  it('讀取被拒絕時回報會籍失效，不留私人資料', async () => {
    server.use(http.get(url, () => problem(404, 'GUILD_NOT_FOUND')));
    const { lost } = visitMaple();
    await waitFor(() => {
      expect(lost).toHaveBeenCalledWith(maple.id);
    });
  });

  it('只有公會聊天本身被拒才回報，撤銷幹部資格仍能聊天', async () => {
    const { lost } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    act(() => {
      FakeSocket.last.emit('subscription.revoked', { room: room + ':officers' });
    });
    expect(lost).not.toHaveBeenCalled();
    send('成員仍可聊天');
    expect(FakeSocket.last.chats).toHaveLength(1);
    const subscribe = FakeSocket.last.sent.find(
      (frame) => frame.op === 'subscribe' && frame.room === room,
    );
    act(() => {
      FakeSocket.last.receive({
        op: 'error',
        ref: subscribe?.ref,
        code: 'ACCESS_FORBIDDEN',
        message: '',
      });
    });
    expect(lost).toHaveBeenCalledWith(maple.id);
  });

  it('換帳號即使同公會也回到大廳，清除舊內容與待確認訊息', async () => {
    const { update, me } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('上一個帳號送出');
    type('上一個帳號的草稿');
    const next = { ...me, account: { ...me.account, id: '01a23ecd-3333-7000-8000-000000000009' } };
    server.use(http.get(url, () => page(7, 7)));
    update({ account: next.account.id, me: next });
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    expect(screen.queryByText('上一個帳號送出')).toBeNull();
    choose(maple.title);
    await screen.findByRole('log', { name: '公會聊天訊息' });
    await within(log()).findByText('第7則');
    expect(input().value).toBe('');
    await reconnect();
    expect(FakeSocket.last.chats).toHaveLength(0);
  });

  it('發言失去資格時回報該公會，重連不再送出其他待確認訊息', async () => {
    const { lost, update } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('一');
    send('二');
    reply({ op: 'error', code: 'ACCESS_FORBIDDEN', message: '' });
    expect(lost).toHaveBeenCalledWith(maple.id);
    update({ guilds: [] });
    await reconnect();
    expect(FakeSocket.last.chats).toHaveLength(0);
    expect(screen.queryByText('一')).toBeNull();
  });

  it('失去資格後清除草稿、傳送倒數與歷史，舊回應與即時訊息不會顯示在重新加入的聊天室', async () => {
    const pending = pendingResponse();
    const read = vi
      .fn<() => Response | Promise<Response>>()
      .mockReturnValueOnce(pending.promise)
      .mockReturnValue(page(3, 3));
    server.use(http.get(url, () => read()));
    const { update } = visitMaple();
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    send('原稿');
    type('未送出');
    reply(LIMITED);
    update({ guilds: [] });
    expect(screen.queryByRole('button', { name: maple.title })).toBeNull();
    expect(FakeSocket.last.rooms('unsubscribe')).toContain(room);
    pending.resolve(page(1, 1));
    receive({ ...post(2), mention: null }, room);
    await advance(5000);
    expect(FakeSocket.last.chats).toHaveLength(1);
    update({ guilds: [maple] });
    choose(maple.title);
    await screen.findByRole('log', { name: '公會聊天訊息' });
    await within(log()).findByText('第3則');
    expect(within(log()).queryAllByText(/^第[12]則$/)).toEqual([]);
    expect(input().value).toBe('');
  });

  it.each(['尚未收到確認', '等待限流倒數'])(
    '斷線期間重新入會，同一角色也不會重送%s的訊息或還原舊草稿',
    async (status) => {
      const { update } = visitMaple();
      await screen.findByText('第1則');
      send('離會前送出');
      expect(FakeSocket.last.chats).toHaveLength(1);
      if (status === '等待限流倒數') reply(LIMITED);
      type('離會前的草稿');
      update({ guildsConfirmed: false });
      await reconnect();
      server.use(http.get(url, () => page(7, 7)));
      update({ guildsConfirmed: true, guilds: [rejoined] });
      await advance(6000);
      expect(FakeSocket.last.chats).toHaveLength(0);
      expect(FakeSocket.last.rooms('subscribe')).toContain(room);
      await screen.findByRole('log', { name: '大廳聊天訊息' });
      choose(maple.title);
      await within(log()).findByText('第7則');
      expect(screen.queryByText('離會前送出')).toBeNull();
      expect(input().value).toBe('');
      send('重新加入後送出');
      expect(FakeSocket.last.chats).toEqual([
        expect.objectContaining({ room, body_html: '重新加入後送出' }),
      ]);
    },
  );

  it('直接換成新會籍，重讀期間不沿用歷史與未讀數，其他公會保留原草稿', async () => {
    const { update } = open({ guilds: [maple, snow] });
    choose(snow.title);
    await waitFor(() => {
      expect(screen.getAllByText('第1則')).toHaveLength(2);
    });
    type('雪境的草稿');
    receive({ ...post(2), mention: null }, room);
    await screen.findByRole('button', { name: '楓之旅人，1 則未讀' });
    const latest = pendingResponse();
    server.use(http.get(url, () => latest.promise));
    update({ guilds: [rejoined, snow] });
    expect(input().value).toBe('雪境的草稿');
    expect(button(maple.title)).toBeTruthy();
    expect(screen.queryByText('第2則')).toBeNull();
    latest.resolve(page(10, 20));
    await screen.findByText('第20則');
    expect(button(maple.title)).toBeTruthy();
    receive({ ...post(21), mention: null }, room);
    await screen.findByRole('button', { name: '楓之旅人，1 則未讀' });
  });

  it('首批歷史還沒回來，已送出的公會發言就顯示傳送中', async () => {
    const history = pendingResponse();
    server.use(http.get(url, () => history.promise));
    visitMaple();
    try {
      send('先說一聲');
      expect(input().value).toBe('');
      expect(within(log()).getByText('傳送中')).toBeTruthy();
      expect(within(log()).getByText('先說一聲')).toBeTruthy();
    } finally {
      history.resolve(page(1, 1));
    }
    await screen.findByText('第1則');
    expect(within(log()).getAllByText('先說一聲')).toHaveLength(1);
  });

  it('首批歷史有本人說過的同一句話，仍等本次發言的推播或確認', async () => {
    const history = pendingResponse();
    server.use(http.get(url, async () => (await history.promise).clone()));
    visitMaple();
    send('收到');
    history.resolve(
      HttpResponse.json({
        items: [{ ...post(1, '收到'), sender: roles.hoshino }, post(2)],
        next_cursor: null,
      }),
    );
    await screen.findByText('第2則');
    expect(within(log()).getAllByText('收到')).toHaveLength(2);
    expect(within(log()).getByText('傳送中')).toBeTruthy();
    receive({ ...post(3, '收到'), sender: roles.hoshino, mention: null }, room);
    await waitFor(() => {
      expect(within(log()).queryByText('傳送中')).toBeNull();
    });
    accept(3);
    expect(within(log()).getAllByText('收到')).toHaveLength(2);
  });

  it('首批歷史先讀到自己的發言，同編號推播稍後才到，未收到確認也不重複顯示', async () => {
    const history = pendingResponse();
    server.use(http.get(url, async () => (await history.promise).clone()));
    visitMaple();
    send('確認收到');
    const event = { ...post(2, '確認收到'), sender: roles.hoshino, mention: null };
    history.resolve(HttpResponse.json({ items: [post(1), event], next_cursor: null }));
    await screen.findByText('第1則');
    expect(within(log()).getByText('傳送中')).toBeTruthy();
    receive(event, room);
    await waitFor(() => {
      expect(within(log()).queryByText('傳送中')).toBeNull();
      expect(within(log()).getAllByText('確認收到')).toHaveLength(1);
    });
  });

  it.each(['本人', '其他會員'])('訂閱補讀不覆蓋%s的推播紀錄', async (author) => {
    const mine = author === '本人';
    const first = pendingResponse();
    const second = pendingResponse();
    const read = vi.fn(async () => (await second.promise).clone());
    server.use(
      http.get(url, () => first.promise, { once: true }),
      http.get(url, read),
    );
    const { client } = open();
    if (mine) {
      choose(maple.title);
      send('先到的訊息');
    }
    const item = post(2, '先到的訊息');
    const event = { ...item, sender: mine ? roles.hoshino : item.sender, mention: null };
    const page = () => HttpResponse.json({ items: [post(1), event], next_cursor: null });
    first.resolve(page());
    await screen.findByText('第1則');
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const subscribe = FakeSocket.last.sent.find(
      (frame) => frame.op === 'subscribe' && frame.room === room,
    );
    act(() => {
      FakeSocket.last.receive({ op: 'ack', ref: subscribe?.ref });
    });
    function expectLive() {
      if (mine) {
        expect(within(log()).queryByText('傳送中')).toBeNull();
        expect(within(log()).getAllByText('先到的訊息')).toHaveLength(1);
      } else expect(button(/楓之旅人，1 則未讀/)).toBeTruthy();
    }
    try {
      await waitFor(() => {
        expect(read).toHaveBeenCalled();
      });
      receive(event, room);
      await waitFor(expectLive);
    } finally {
      second.resolve(page());
    }
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    await advance(100);
    expectLive();
  });

  it.each(['核對期間才發言', '核對期間收到最後一筆確認'])(
    '%s，待送清單曾經為空仍須遵守身分重驗的開始與結束',
    async (phase) => {
      const { client, me } = visitMaple();
      await screen.findByText('第1則');
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      const first = phase === '核對期間才發言';
      if (!first) send('先前發言');
      const check = pendingResponse();
      const read = vi.fn(async () => (await check.promise).clone());
      server.use(http.get(base + '/me', read));
      try {
        act(() => {
          FakeSocket.last.emit(
            'character.updated',
            { character_id: me.character?.id },
            'account:' + me.account.id,
          );
        });
        await waitFor(() => {
          expect(read).toHaveBeenCalled();
        });
        if (first) send('核對中的發言');
        else accept(2);
        await advance(4500);
        expect(FakeSocket.last.chats).toHaveLength(first ? 0 : 1);
      } finally {
        check.resolve(HttpResponse.json(me));
      }
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
        expect(FakeSocket.last.chats).toHaveLength(1);
      });
      if (!first) send('確認後發言');
      const original = FakeSocket.last.chats.at(-1);
      reply(LIMITED);
      await advance(4500);
      expect(FakeSocket.last.chats).toHaveLength(first ? 2 : 3);
      expect(FakeSocket.last.chats.at(-1)?.client_msg_id).toBe(original?.client_msg_id);
    },
  );

  it.each(['第一次限流', '重送後限流', '會籍先確認'])(
    '%s，身分核對跨過重送期限，同一角色確認後才重送一次',
    async (phase) => {
      const { client, me, update } = visitMaple();
      await screen.findByText('第1則');
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      send('確認後再送');
      const original = FakeSocket.last.chats[0];
      if (phase === '重送後限流') {
        update({ guildsConfirmed: false });
        update({ guildsConfirmed: true });
        expect(FakeSocket.last.chats).toHaveLength(2);
      }
      reply(LIMITED);
      const count = FakeSocket.last.chats.length;
      if (phase === '會籍先確認') update({ guildsChecking: true });
      const check = pendingResponse();
      const read = vi.fn(async () => (await check.promise).clone());
      server.use(http.get(base + '/me', read));
      try {
        act(() => {
          FakeSocket.last.emit(
            'character.updated',
            { character_id: me.character?.id },
            'account:' + me.account.id,
          );
        });
        await waitFor(() => {
          expect(read).toHaveBeenCalled();
        });
        await advance(4500);
        if (phase === '會籍先確認') update({ guildsChecking: false });
        expect(FakeSocket.last.chats).toHaveLength(count);
      } finally {
        check.resolve(HttpResponse.json(me));
      }
      await waitFor(() => {
        expect(FakeSocket.last.chats).toHaveLength(count + 1);
      });
      expect(FakeSocket.last.chats.at(-1)?.client_msg_id).toBe(original?.client_msg_id);
      await advance(5000);
      expect(FakeSocket.last.chats).toHaveLength(count + 1);
    },
  );

  it('公會重連後收到訊息編號衝突就停止重送，重讀後只保留伺服器訊息', async () => {
    const { update } = visitMaple();
    await screen.findByText('第1則');
    send('尚未確認的文字');
    const pending = FakeSocket.last.chats[0];
    update({ guildsConfirmed: false });
    await reconnect();
    update({ guildsConfirmed: true });
    await waitFor(() => {
      expectResent(pending);
    });
    await screen.findByText('第1則');
    const read = vi.fn(() => page(1, 2));
    server.use(http.get(url, read));
    reply({ op: 'error', code: 'MESSAGING_CHAT_CLIENT_ID_CONFLICT', message: '' });
    await advance(5000);
    await screen.findByText('第2則');
    expect(read).toHaveBeenCalled();
    expect(within(log()).queryByText('傳送中')).toBeNull();
    expect(within(log()).queryByText('尚未確認的文字')).toBeNull();
    expect(within(log()).getAllByText('第1則')).toHaveLength(1);
    expect(input().value).toBe('');
    await advance(6000);
    expect(FakeSocket.last.chats).toHaveLength(1);
  });

  it('重連時等待確認會籍及同一角色才重送相同的訊息編號與內容', async () => {
    const { update } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('集合 & <一團>');
    const pending = FakeSocket.last.chats[0];
    update({ guildsConfirmed: false });
    await reconnect();
    await advance(6000);
    expect(FakeSocket.last.chats).toHaveLength(0);
    expect(screen.queryByRole('log', { name: '公會聊天訊息' })).toBeNull();
    update({ guildsConfirmed: true });
    await waitFor(() => {
      expect(FakeSocket.last.chats).toHaveLength(1);
    });
    expectResent(pending);
  });

  it.each(['尚未收到確認', '等待限流倒數'])(
    '跨分頁通知後同一會籍與角色沿用原編號及期限，繼續送出%s的訊息',
    async (status) => {
      const { update, me } = visitMaple();
      await screen.findByRole('log', { name: '公會聊天訊息' });
      send('跨分頁前的發言');
      const before = FakeSocket.last;
      const pending = before.chats[0];
      type('繼續輸入的草稿');
      const limited = status === '等待限流倒數';
      if (limited) reply(LIMITED);
      act(notifySessionChanged);
      await advance(1500);
      expect(FakeSocket.last).not.toBe(before);
      update({ guildsConfirmed: false, me: undefined });
      act(() => {
        FakeSocket.last.accept();
      });
      expect(FakeSocket.last.chats).toHaveLength(0);
      update({ guildsConfirmed: true, me });
      if (limited) {
        expect(input().value).toContain('傳送太頻繁');
        expect(FakeSocket.last.chats).toHaveLength(0);
        await advance(3000);
      }
      expectResent(pending);
      expect(input().value).toBe('繼續輸入的草稿');
    },
  );

  it('背景讀取會籍時保留對話、焦點與草稿，核對完成才可送出', async () => {
    const { update } = visitMaple();
    await screen.findByText('第1則');
    const composer = input();
    composer.focus();
    type('寫到一半');
    update({ guildsChecking: true });
    expect(input()).toBe(composer);
    expect(document.activeElement).toBe(composer);
    expect(composer.value).toBe('寫到一半');
    type('繼續輸入');
    fireEvent.keyDown(composer, { key: 'Enter' });
    send();
    expect(FakeSocket.last.chats).toHaveLength(0);
    expect(FakeSocket.last.rooms('unsubscribe')).not.toContain(room);
    update({ guildsChecking: false });
    expect(input().value).toBe('繼續輸入');
    send();
    expect(FakeSocket.last.chats).toEqual([
      expect.objectContaining({ room, body_html: '繼續輸入' }),
    ]);
  });

  it.each(['REQUEST_RATE_LIMITED', 'SYSTEM_SESSION_VERIFYING'])(
    '背景核對會籍慢於 %s 的重送期限，同次入會且角色不變才以原編號繼續',
    async (code) => {
      const { update } = visitMaple();
      await screen.findByText('第1則');
      send('稍後繼續');
      const socket = FakeSocket.last;
      const first = socket.chats[0];
      reply({ ...LIMITED, code });
      update({ guildsChecking: true });
      await advance(4600);
      expect(socket.chats).toHaveLength(1);
      expect(socket.rooms('unsubscribe')).not.toContain(room);
      update({ guildsChecking: false });
      expect(socket.chats).toHaveLength(2);
      expect(socket.chats[1]).toEqual({ ...first, ref: socket.chats[1]?.ref });
      accept(2);
      await advance(5000);
      expect(socket.chats).toHaveLength(2);
    },
  );

  it.each(['REQUEST_RATE_LIMITED', 'SYSTEM_SESSION_VERIFYING'])(
    '背景讀取會籍期間才收到 %s，同一會籍提早核對完成仍遵守原重送期限',
    async (code) => {
      const { update } = visitMaple();
      await screen.findByText('第1則');
      send('晚到的限流回覆');
      const socket = FakeSocket.last;
      const first = socket.chats[0];
      update({ guildsChecking: true });
      reply({ ...LIMITED, code });
      await advance(1000);
      update({ guildsChecking: false });
      await advance(1000);
      expect(socket.chats).toHaveLength(1);
      expect(input().readOnly).toBe(code === 'REQUEST_RATE_LIMITED');
      await advance(2500);
      expect(socket.chats).toHaveLength(2);
      expect(socket.chats[1]).toEqual({ ...first, ref: socket.chats[1]?.ref });
    },
  );

  it.each(['先收到回覆', '先核對完成'])('背景讀取會籍時%s，原訊息只送一次', async (order) => {
    const { update } = visitMaple();
    await screen.findByText('第1則');
    send('已傳送');
    update({ guildsChecking: true });
    if (order === '先收到回覆') accept(2);
    update({ guildsChecking: false });
    if (order === '先核對完成') accept(2, 0);
    expect(FakeSocket.last.chats).toHaveLength(1);
    await waitFor(() => {
      expect(within(log()).queryByText('傳送中')).toBeNull();
      expect(within(log()).getAllByText('已傳送')).toHaveLength(1);
    });
  });

  it('背景讀取會籍期間才開始倒數，期限已滿仍等核對完成才能重送', async () => {
    const { update } = visitMaple();
    await screen.findByText('第1則');
    send('跨越期限');
    const socket = FakeSocket.last;
    const first = socket.chats[0];
    update({ guildsChecking: true });
    reply(LIMITED);
    await advance(4600);
    expect(socket.chats).toHaveLength(1);
    update({ guildsChecking: false });
    expect(socket.chats).toHaveLength(2);
    expect(socket.chats[1]).toEqual({ ...first, ref: socket.chats[1]?.ref });
  });

  it.each(['重新入會', '換角色'])('背景核對後%s不自動送出原文字', async (change) => {
    const { update, me } = visitMaple();
    await screen.findByText('第1則');
    send('原角色的訊息');
    reply(LIMITED);
    update({ guildsChecking: true });
    await advance(4500);
    expect(FakeSocket.last.chats).toHaveLength(1);
    if (change === '重新入會') {
      update({ guildsChecking: false, guilds: [rejoined] });
      choose(maple.title);
      expect(input().value).toBe('');
    } else {
      update({ guildsChecking: false, me: { ...me, character: roles.aoi } });
      expect(input().value).toBe('原角色的訊息');
    }
    await advance(5000);
    expect(FakeSocket.last.chats).toHaveLength(1);
  });

  it('切回前景時立即停止倒數重送，會籍確認前即使連線仍在也不送出', async () => {
    const { update } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('倒數即將結束');
    const socket = FakeSocket.last;
    const pending = socket.chats[0];
    reply(LIMITED);
    try {
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
        vi.advanceTimersByTime(4100);
      });
      update({ guildsConfirmed: false });
      expect(socket.chats).toHaveLength(1);
      update({ guildsConfirmed: true });
      expect(FakeSocket.last).toBe(socket);
      expect(socket.chats).toHaveLength(2);
      expect(socket.chats[1]).toEqual({ ...pending, ref: socket.chats[1]?.ref });
    } finally {
      focusManager.setFocused(undefined);
    }
  });

  it.each(['重連', '會籍重讀'])(
    '%s後公會發言重送被限流，維持傳送中且不鎖定輸入框，再次核對仍遵守重送期限',
    async (cause) => {
      const { update } = visitMaple();
      await screen.findByRole('log', { name: '公會聊天訊息' });
      send('待確認的發言');
      const pending = FakeSocket.last.chats[0];
      type('下一則');
      update({ guildsConfirmed: false });
      if (cause === '重連') await reconnect();
      update({ guildsConfirmed: true });
      expect(FakeSocket.last.chats).toHaveLength(cause === '重連' ? 1 : 2);
      expect(FakeSocket.last.chats.at(-1)?.client_msg_id).toBe(pending?.client_msg_id);
      reply(LIMITED);
      expect(input().readOnly).toBe(false);
      expect(input().value).toBe('下一則');
      expect(within(log()).getByText('傳送中')).toBeTruthy();
      update({ guildsConfirmed: false });
      act(() => {
        FakeSocket.last.drop();
      });
      await advance(2000);
      act(() => {
        FakeSocket.last.accept();
      });
      update({ guildsConfirmed: true });
      await advance(1000);
      expect(FakeSocket.last.chats).toHaveLength(0);
      await advance(1500);
      expectResent(pending);
      accept(2);
      await waitFor(() => {
        expect(within(log()).queryByText('傳送中')).toBeNull();
      });
    },
  );

  it.each(['重連', '切回前景'])(
    '伺服器暫時無法核對身分時%s，恢復公會會籍後仍遵守重送期限',
    async (cause) => {
      const { update } = visitMaple();
      await screen.findByRole('log', { name: '公會聊天訊息' });
      send('等待伺服器核對');
      const pending = FakeSocket.last.chats[0];
      reply({ op: 'error', code: 'SYSTEM_SESSION_VERIFYING', message: '', retry_after: 4 });
      try {
        if (cause === '切回前景') {
          act(() => {
            focusManager.setFocused(false);
            focusManager.setFocused(true);
          });
        }
        update({ guildsConfirmed: false });
        if (cause === '重連') await reconnect();
        else await advance(1000);
        const sent = cause === '重連' ? 0 : 1;
        update({ guildsConfirmed: true });
        await advance(1000);
        expect(FakeSocket.last.chats).toHaveLength(sent);
        expect(input().readOnly).toBe(false);
        expect(within(log()).getByText('傳送中')).toBeTruthy();
        update({ guildsConfirmed: false });
        await advance(2500);
        expect(FakeSocket.last.chats).toHaveLength(sent);
        update({ guildsConfirmed: true });
        expect(FakeSocket.last.chats).toHaveLength(sent + 1);
        expect(FakeSocket.last.chats.at(-1)?.client_msg_id).toBe(pending?.client_msg_id);
      } finally {
        focusManager.setFocused(undefined);
      }
    },
  );

  it.each(['失去會籍', '重新入會'])(
    '核對時收到舊的發言確認，%s後不顯示內容，也取消其他訊息的重送期限',
    async (change) => {
      const { update } = visitMaple();
      await screen.findByText('第1則');
      send('先前未收到確認的發言');
      send('等待身分核對的發言');
      reply({ op: 'error', code: 'SYSTEM_SESSION_VERIFYING', message: '', retry_after: 4 });
      update({ guildsConfirmed: false });
      accept(8, 0);
      update({ guildsConfirmed: true, guilds: change === '失去會籍' ? [] : [rejoined] });
      await advance(5000);
      expect(FakeSocket.last.chats).toHaveLength(2);
      await reconnect();
      expect(FakeSocket.last.chats).toHaveLength(0);
      expect(screen.queryByText('先前未收到確認的發言')).toBeNull();
      expect(screen.queryByText('等待身分核對的發言')).toBeNull();
      if (change === '重新入會') {
        choose(maple.title);
        await screen.findByRole('log', { name: '公會聊天訊息' });
        expect(input().value).toBe('');
      }
    },
  );

  it('重連時發言角色改變，只保留原文為草稿', async () => {
    const { update, me } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('集合 & <一團>');
    update({ guildsConfirmed: false });
    await reconnect();
    update({ guildsConfirmed: true, me: { ...me, character: roles.aoi } });
    await advance(6000);
    expect(FakeSocket.last.chats).toHaveLength(0);
    expect(input().value).toBe('集合 & <一團>');
  });

  it('重連成功後先停止訂閱和待確認訊息，會籍重驗前不處理聊天室事件', async () => {
    const { update } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('先等一下');
    await reconnect();
    expect(FakeSocket.last.chats).toHaveLength(0);
    expect(FakeSocket.last.rooms('subscribe')).not.toContain(room);
    update({ guildsConfirmed: false });
    receive({ ...post(8, '沒有資格時的訊息'), mention: null }, room);
    update({ guildsConfirmed: true });
    expect(FakeSocket.last.rooms('subscribe')).toContain(room);
    expect(FakeSocket.last.chats).toHaveLength(1);
    expect(screen.queryByText('沒有資格時的訊息')).toBeNull();
  });

  it('公會首批歷史到達前的即時訊息也算未讀，重疊的紀錄與自己的發言不重複計入', async () => {
    const history = pendingResponse();
    server.use(http.get(url, () => history.promise));
    open();
    await screen.findByText('大廳訊息');
    receive({ ...post(17), mention: null }, room);
    receive({ ...post(17), mention: null }, room);
    receive({ ...post(18), sender: roles.aoi, mention: null }, room);
    receive({ ...post(20), mention: null }, room);
    await screen.findByText('第20則');
    await screen.findByRole('button', { name: '楓之旅人，2 則未讀' });
    history.resolve(page(1, 17));
    await screen.findByText('第1則');
    expect(button('楓之旅人，2 則未讀')).toBeTruthy();
    choose(/楓之旅人/);
    expect(within(log()).getAllByText('第17則')).toHaveLength(1);
    expect(button(maple.title)).toBeTruthy();
  });

  it('首批歷史與推播同時完成時只把即時訊息算成未讀', async () => {
    const history = pendingResponse();
    server.use(http.get(url, () => history.promise));
    open();
    await screen.findByText('大廳訊息');
    receive({ ...post(17), mention: null }, room);
    history.resolve(page(1, 18));
    await screen.findByText('第18則');
    expect(button('楓之旅人，1 則未讀')).toBeTruthy();
  });

  it('還沒收到首批歷史時也只保留最新一百則即時訊息', async () => {
    const history = pendingResponse();
    server.use(http.get(url, () => history.promise));
    visitMaple();
    await screen.findByText('大廳訊息');
    for (let id = 1; id <= 101; id++) receive({ ...post(id), mention: null }, room);
    await screen.findByText('第101則');
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(100);
    expect(within(log()).queryByText('第1則')).toBeNull();
    history.resolve(HttpResponse.json({ items: [post(100, '已核對第一百則')], next_cursor: '20' }));
    await within(log()).findByText('已核對第一百則');
    expect(within(log()).getAllByRole('time')).toHaveLength(100);
    expect(within(log()).getByText('第101則')).toBeTruthy();
  });

  it('手機聊天合計隊伍一則與公會四則未讀，讀取公會只清除該會的未讀數', async () => {
    setWidth(390);
    const tab = document.createElement('div');
    server.use(
      http.get(base + '/parties/' + maple.id + '/messages', () =>
        HttpResponse.json({ items: [said(1, '隊伍記錄')], next_cursor: null }),
      ),
    );
    const { update } = open({
      tab,
      visible: false,
      parties: [{ id: maple.id, title: '遠征隊' }],
    });
    await screen.findByText('隊伍記錄');
    await screen.findByText('第1則');
    receive(said(2, '集合'), 'party:' + maple.id + ':chat');
    for (let id = 2; id <= 5; id++) receive({ ...post(id), mention: null }, room);
    await within(tab).findByText('5 則未讀');
    update({ visible: true });
    expect(button('遠征隊，1 則未讀')).toBeTruthy();
    choose('楓之旅人，4 則未讀');
    expect(within(tab).getByText('1 則未讀')).toBeTruthy();
    expect(button(maple.title).getAttribute('aria-current')).toBe('true');
  });

  it('聊天歷史與即時訊息合併只保留最新一百則，自己發言和初次讀取都不增加未讀數', async () => {
    server.use(http.get(url, () => page(1, 100)));
    open();
    await screen.findByText('第100則');
    receive({ ...post(101), sender: roles.aoi, mention: null }, room);
    receive({ ...post(102), mention: null }, room);
    receive({ ...post(102), mention: null }, room);
    await screen.findByRole('button', { name: /楓之旅人，1 則未讀/ });
    choose(/楓之旅人/);
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(100);
    expect(within(log()).queryByText('第2則')).toBeNull();
    expect(within(log()).getByText('第3則')).toBeTruthy();
    expect(button(maple.title).getAttribute('aria-current')).toBe('true');
  });

  it('重新加入後不把離開期間的歷史算進未讀數', async () => {
    const { update } = open();
    await screen.findByText('第1則');
    receive({ ...post(2), mention: null }, room);
    await screen.findByRole('button', { name: /楓之旅人，1 則未讀/ });
    update({ guilds: [] });
    server.use(http.get(url, () => page(10, 20)));
    update({ guilds: [maple] });
    await screen.findByText('第20則');
    expect(button(maple.title)).toBeTruthy();
  });

  it('重查歷史失敗保留已確認的訊息，重試後補上中間的訊息', async () => {
    const read = vi
      .fn<() => Response>()
      .mockReturnValueOnce(page(1, 3))
      .mockReturnValueOnce(problem(400, 'REQUEST_VALIDATION_FAILED'))
      .mockReturnValueOnce(page(1, 5));
    server.use(http.get(url, () => read()));
    const { update } = visitMaple();
    await screen.findByText('第3則');
    update({ guildsConfirmed: false });
    update({ guildsConfirmed: true });
    await screen.findByRole('alert');
    expect(within(log()).getByText('第1則')).toBeTruthy();
    choose('重試');
    await within(log()).findByText('第5則');
    expect(within(log()).getAllByText(/^第\d+則$/)).toHaveLength(5);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('訂閱確認前已開始讀取的紀錄不能遮蓋接縫，補讀後不重複加入同一則', async () => {
    const initial = pendingResponse();
    const read = vi
      .fn<() => Response | Promise<Response>>()
      .mockReturnValueOnce(initial.promise)
      .mockReturnValue(page(1, 2));
    server.use(http.get(url, () => read()));
    visitMaple();
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    const subscribe = FakeSocket.last.sent.find(
      (frame) => frame.op === 'subscribe' && frame.room === room,
    );
    act(() => {
      FakeSocket.last.receive({ op: 'ack', ref: subscribe?.ref });
    });
    initial.resolve(page(1, 1));
    await screen.findByText('第2則');
    receive({ ...post(2), mention: null }, room);
    await advance(100);
    expect(within(log()).getAllByText('第2則')).toHaveLength(1);
  });

  it('同一個限制倒數跨過重連，重驗成功也不能提早重送', async () => {
    const { update } = visitMaple();
    await screen.findByRole('log', { name: '公會聊天訊息' });
    send('限流內容');
    const pending = FakeSocket.last.chats[0];
    reply(LIMITED);
    update({ guildsConfirmed: false });
    await reconnect();
    update({ guildsConfirmed: true });
    expect(FakeSocket.last.chats).toHaveLength(0);
    await advance(4000);
    expectResent(pending);
  });
});
