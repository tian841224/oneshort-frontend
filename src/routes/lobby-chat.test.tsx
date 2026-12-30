import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publicRooms, server } from '../mocks/server';
import { advance, button, openApp, setWidth } from '../mocks/app';
import {
  accept,
  input,
  LIMITED,
  log,
  receive,
  reconnect,
  reply,
  rows,
  send,
  type,
} from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import { base, guest, problem, roles, serveMember } from '../features/identity/fixtures';
import { historyUrl, said } from '../features/messaging/fixtures';
import type { ChatMessage } from '../features/messaging/rules';
import { jobs, room } from '../features/party/fixtures';
import { emitSessionEvent } from '../shared/api/session-events';
import './-community';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    // 臺灣時間 2026-12-24 20:50。
    now: new Date('2026-12-24T12:50:00Z'),
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get(base + '/me', () => HttpResponse.json(guest)),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [{ id: 0, name: '初心者' }, ...jobs], next_cursor: null }),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  setWidth(1024);
});

function serveHistory(...items: ChatMessage[]) {
  const read = vi.fn(() => HttpResponse.json({ items, next_cursor: null }));
  server.use(http.get(historyUrl, read));
  return read;
}

/** 讀取訊息時被限流，3 秒後才能再讀。 */
function serveLimited() {
  const read = vi.fn(() => {
    const response = problem(429, 'REQUEST_RATE_LIMITED');
    response.headers.set('Retry-After', '3');
    return response;
  });
  server.use(http.get(historyUrl, read));
  return read;
}

/** 開啟大廳並連上即時連線。 */
async function openLobby() {
  const app = await openApp('/');
  await screen.findByRole('log', { name: '大廳聊天訊息' });
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: '登入中' })).toBeNull();
    expect(button('送出').disabled).toBe(false);
  });
  act(() => {
    FakeSocket.last.accept();
  });
  return app;
}

describe('讀取訊息', () => {
  it('依日期分段，顯示名稱、角色代碼、等級、職業、時間與內容，訪客沒有代碼', async () => {
    const peach = said(2, '有人要一起解天空之城嗎？');
    serveHistory(
      said(1, '昨天的訊息', { created_at: '2026-12-23T15:00:00Z' }),
      { ...peach, sender: { ...peach.sender, player_code: 'PT141520' } },
      said(3, '<b>我</b>可以', { sender: guest.character }),
    );
    await openLobby();
    await waitFor(() => {
      expect(rows()).toEqual([
        '昨天',
        '白桃氣泡｜Lv. 141 初心者｜23:00｜昨天的訊息',
        '今天',
        '白桃氣泡｜#PT141520｜Lv. 141 初心者｜20:46｜有人要一起解天空之城嗎？',
        '雨音｜Lv. 1 初心者｜20:46｜<b>我</b>可以',
      ]);
    });
  });

  it('沒有訊息時說明，收到第一則後改為顯示訊息', async () => {
    await openLobby();
    expect(await within(log()).findByText('尚無聊天訊息')).toBeTruthy();
    receive(said(1, '嗨'));
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '白桃氣泡｜Lv. 141 初心者｜20:46｜嗨']);
    });
    expect(screen.queryByText('尚無聊天訊息')).toBeNull();
  });

  it('收到新訊息時直接加上，不再讀取。重複的訊息與其他房間的訊息不顯示', async () => {
    const read = serveHistory(said(1, '一'));
    await openLobby();
    // 第一次訂閱成功後補讀一次，之後不再讀取。
    const joined = FakeSocket.last.sent.find((frame) => frame.room === 'lobby');
    act(() => {
      FakeSocket.last.receive({ op: 'ack', ref: joined?.ref });
    });
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
    receive(said(2, '二'));
    receive(said(2, '二'));
    receive(said(3, '公會的訊息'), 'guild:1');
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(rows().at(-1)).toContain('二');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('讀取期間抵達的訊息，讀取完成後仍保留', async () => {
    const pending: (() => void)[] = [];
    server.use(
      http.get(historyUrl, async () => {
        await new Promise<void>((resolve) => pending.push(resolve));
        return HttpResponse.json({ items: [said(1, '較舊的訊息')], next_cursor: null });
      }),
    );
    await openApp('/');
    await waitFor(() => {
      expect(pending).toHaveLength(1);
    });
    act(() => {
      FakeSocket.last.accept();
    });
    receive(said(2, '剛抵達的訊息'));
    pending[0]?.();
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(rows()[1]).toContain('較舊的訊息');
    expect(rows()[2]).toContain('剛抵達的訊息');
  });

  it('讀取失敗時說明原因，可以重試。限流時倒數後才能再按', async () => {
    serveLimited();
    await openApp('/');
    expect((await screen.findByText('操作太頻繁，請稍後再試')).getAttribute('role')).toBe('alert');
    expect(button('3 秒後可重試').disabled).toBe(true);
    serveHistory(said(1, '恢復了'));
    await advance(3000);
    fireEvent.click(button('重試'));
    await waitFor(() => {
      expect(rows().at(-1)).toContain('恢復了');
    });
  });

  it('讀取失敗後收到新訊息時重讀，不會只顯示那一則', async () => {
    server.use(http.get(historyUrl, () => problem(400, 'REQUEST_VALIDATION_FAILED')));
    await openApp('/');
    await screen.findByText('輸入的資料格式不正確');
    act(() => {
      FakeSocket.last.accept();
    });
    serveHistory(said(1, '較舊的訊息'), said(2, '新訊息'));
    receive(said(2, '新訊息'));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
  });
});

describe('讀取訊息被限流', () => {
  const countdown = () => screen.findByRole('button', { name: /^\d 秒後可重試$/ });

  it('已有內容時收到新訊息會直接加上，倒數期間不重讀', async () => {
    serveHistory(said(1, '一'));
    await openLobby();
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    const read = serveLimited();
    // 第一次訂閱成功後會補讀一次。
    const joined = FakeSocket.last.sent.find((frame) => frame.room === 'lobby');
    act(() => {
      FakeSocket.last.receive({ op: 'ack', ref: joined?.ref });
    });
    await countdown();
    receive(said(2, '二'));
    receive(said(3, '三'));
    await waitFor(() => {
      expect(rows()).toHaveLength(4);
    });
    await advance(100);
    expect(await countdown()).toBeTruthy();
    expect(read).toHaveBeenCalledOnce();
  });

  it('還沒有內容時仍顯示自己送出的訊息，重試後補齊', async () => {
    const read = serveLimited();
    await openApp('/');
    await countdown();
    act(() => {
      FakeSocket.last.accept();
    });
    await waitFor(() => {
      expect(button('送出').disabled).toBe(false);
    });
    send('嗨');
    accept(2);
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '雨音｜Lv. 1 初心者｜20:50｜嗨']);
    });
    expect(await countdown()).toBeTruthy();
    expect(read).toHaveBeenCalledOnce();
    serveHistory(said(1, '較舊的訊息'), said(2, '嗨', { sender: guest.character }));
    await advance(3000);
    fireEvent.click(button('重試'));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(rows()[1]).toContain('較舊的訊息');
  });
});

describe('重讀訊息', () => {
  it('第一次讀取重試期間收到訊息，最後仍失敗時說明原因，重試後補齊', async () => {
    const read = vi.fn(() => problem(500, 'SYSTEM_INTERNAL_ERROR'));
    server.use(http.get(historyUrl, read));
    await openApp('/');
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    act(() => {
      FakeSocket.last.accept();
    });
    receive(said(2, '剛抵達的訊息'));
    // 一次只跨過這一輪的退避時間，避免下一次重試也在同一輪完成。
    for (const [reads, delay] of [
      [2, 1000],
      [3, 2000],
      [4, 4000],
    ] as const) {
      await advance(delay);
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(reads);
      });
    }
    const aside = within(screen.getByRole('complementary'));
    expect(await aside.findByRole('alert')).toBeTruthy();
    expect(rows().at(-1)).toContain('剛抵達的訊息');
    serveHistory(said(1, '較舊的訊息'), said(2, '剛抵達的訊息'));
    fireEvent.click(aside.getByRole('button', { name: '重試' }));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(rows()[1]).toContain('較舊的訊息');
    expect(aside.queryByRole('alert')).toBeNull();
  });
});

describe('送出訊息', () => {
  it('先顯示傳送中，成功後改為時間。後端廣播的同一則不重複顯示', async () => {
    await openLobby();
    send(' 我可以跟龍王 ');
    expect(input().value).toBe('');
    expect(document.activeElement).toBe(input());
    expect(rows()).toEqual(['雨音｜Lv. 1 初心者｜傳送中｜ 我可以跟龍王 ']);
    const [frame] = FakeSocket.last.chats;
    expect(frame).toMatchObject({ room: 'lobby', body: ' 我可以跟龍王 ' });
    expect(frame?.client_msg_id).toMatch(/^[0-9a-f-]{36}$/);
    accept(7);
    receive(said(7, ' 我可以跟龍王 ', { sender: guest.character }));
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '雨音｜Lv. 1 初心者｜20:50｜ 我可以跟龍王 ']);
    });
  });

  it('後端的廣播比結果先抵達時，始終只有一則', async () => {
    await openLobby();
    send('嗨');
    receive(said(7, '嗨', { sender: guest.character }));
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '雨音｜Lv. 1 初心者｜20:46｜嗨']);
    });
    accept(7);
    await advance(100);
    expect(rows()).toHaveLength(2);
  });

  it('後端廣播的發言者和畫面不同時，以廣播的內容為準', async () => {
    await openLobby();
    send('嗨');
    accept(7);
    await waitFor(() => {
      expect(rows().at(-1)).toContain('雨音');
    });
    receive(said(7, '嗨', { sender: { ...guest.character, name: '青嵐' } }));
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '青嵐｜Lv. 1 初心者｜20:46｜嗨']);
    });
  });

  it('只有空白時不送出。後端判定為空白時移除那一則', async () => {
    await openLobby();
    send('   ');
    expect(FakeSocket.last.chats).toEqual([]);
    expect(rows()).toEqual([]);
    send('\u0085嗨');
    reply({ op: 'ack' });
    expect(rows()).toEqual([]);
    expect(input().value).toBe('');
  });

  it('超過長度時說明並保留文字，修改後說明消失', async () => {
    await openLobby();
    const long = '字'.repeat(2001);
    send(long);
    expect(screen.getByRole('alert').textContent).toBe('訊息太長，最多 2000 字。');
    expect(input().value).toBe(long);
    expect(FakeSocket.last.chats).toEqual([]);
    type('短一點');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('未登入時每次送出都開啟登入視窗，保留文字，登入後不自動送出', async () => {
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    await openLobby();
    for (let count = 0; count < 2; count++) {
      send('我想加入');
      expect(await screen.findByRole('dialog', { name: '快速登入' })).toBeTruthy();
      expect(input().value).toBe('我想加入');
      fireEvent.click(button('取消'));
    }
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    act(() => {
      emitSessionEvent('changed');
    });
    await within(screen.getByRole('banner')).findByText('雨音');
    act(() => {
      FakeSocket.last.accept();
    });
    expect(input().value).toBe('我想加入');
    expect(FakeSocket.last.chats).toEqual([]);
    send();
    expect(FakeSocket.last.chats).toMatchObject([{ body: '我想加入' }]);
  });

  it('沒有目前角色時說明原因，不送出', async () => {
    serveMember({ items: [roles.shimo], current: null });
    await openLobby();
    send('嗨');
    expect(screen.getByRole('alert').textContent).toBe('請先從帳號選單選擇目前角色。');
    expect(input().value).toBe('嗨');
    expect(FakeSocket.last.chats).toEqual([]);
  });

  it('後端拒絕時說明原因，把文字放回輸入框，不蓋掉正在輸入的文字', async () => {
    await openLobby();
    send('第一則');
    reply({ op: 'error', code: 'ACCESS_FORBIDDEN', message: '' });
    expect(screen.getByRole('alert').textContent).toBe('你沒有權限執行這個操作');
    expect(input().value).toBe('第一則');
    expect(rows()).toEqual([]);
    send();
    expect(screen.queryByRole('alert')).toBeNull();
    type('正在輸入');
    reply({ op: 'error', code: 'MESSAGING_CHAT_MESSAGE_TOO_LONG', message: '' });
    expect(screen.getByRole('alert').textContent).toBe('訊息太長，最多 2000 字。');
    expect(input().value).toBe('第一則 正在輸入');
  });

  it('後端已不當成登入時，保留文字並開啟登入視窗', async () => {
    await openLobby();
    send('嗨');
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    reply({ op: 'error', code: 'ACCESS_SESSION_REQUIRED', message: '' });
    expect(await screen.findByRole('dialog', { name: '快速登入' })).toBeTruthy();
    expect(input().value).toBe('嗨');
  });

  it('同一個 ID 已有其他訊息時，以後端的紀錄為準', async () => {
    const read = serveHistory(said(1, '已經存在的訊息'));
    await openLobby();
    const before = read.mock.calls.length;
    send('嗨');
    reply({ op: 'error', code: 'MESSAGING_CHAT_CLIENT_ID_CONFLICT', message: '' });
    await waitFor(() => {
      expect(read.mock.calls.length).toBeGreaterThan(before);
    });
    expect(rows()).toHaveLength(2);
    expect(input().value).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('tag 發言人', () => {
  const peach = said(1, '有人要一起解天空之城嗎？');
  const mine = said(2, '我可以', { sender: guest.character });
  const berry = said(3, '我剛下班', {
    sender: { ...peach.sender, id: '01a23ecd-aaaa-7000-8000-000000000002', name: '小莓果' },
  });
  const row = (text: string) => {
    const item = within(log()).getByText(text).closest('li');
    if (!item) throw new Error('找不到訊息');
    return item;
  };
  const marked = (text: string) => row(text).hasAttribute('data-tagged');

  async function openWith(...items: ChatMessage[]) {
    serveHistory(...items);
    await openLobby();
    await waitFor(() => {
      expect(rows().length).toBeGreaterThan(items.length);
    });
  }

  it('點別人的訊息時帶入「@名稱」並標示那一則，送出時附上對方的角色', async () => {
    await openWith(peach, mine);
    fireEvent.click(row('有人要一起解天空之城嗎？'));
    expect(input().value).toBe('@白桃氣泡 ');
    expect(document.activeElement).toBe(input());
    expect(marked('有人要一起解天空之城嗎？')).toBe(true);
    send('@白桃氣泡 我可以一起！');
    expect(FakeSocket.last.chats).toMatchObject([
      { body: '@白桃氣泡 我可以一起！', mention_character_id: peach.sender.id },
    ]);
    expect(input().value).toBe('');
    expect(marked('有人要一起解天空之城嗎？')).toBe(false);
    accept(9);
    await waitFor(() => {
      expect(rows().at(-1)).toBe('雨音｜Lv. 1 初心者｜20:50｜@白桃氣泡 我可以一起！');
    });
    expect(within(log()).getByText('@白桃氣泡').tagName).toBe('STRONG');
    send('大家好');
    expect(FakeSocket.last.chats.at(-1)).not.toHaveProperty('mention_character_id');
  });

  it('後端判定 tag 不成立時，收到廣播後不再強調名稱', async () => {
    await openWith(peach);
    fireEvent.click(row('有人要一起解天空之城嗎？'));
    send('@白桃氣泡 我可以');
    accept(9);
    await waitFor(() => {
      expect(within(log()).getByText('@白桃氣泡').tagName).toBe('STRONG');
    });
    receive(said(9, '@白桃氣泡 我可以', { sender: guest.character, mention: null }));
    await waitFor(() => {
      expect(log().querySelector('strong')).toBeNull();
    });
    expect(rows().at(-1)).toContain('@白桃氣泡 我可以');
  });

  it('可以用鍵盤操作，改點其他人時取代，自己的訊息不能點', async () => {
    await openWith(peach, mine, berry);
    type('一起嗎');
    fireEvent.click(button('tag 白桃氣泡'));
    expect(input().value).toBe('@白桃氣泡 一起嗎');
    fireEvent.click(button('tag 小莓果'));
    expect(input().value).toBe('@小莓果 一起嗎');
    expect(marked('有人要一起解天空之城嗎？')).toBe(false);
    expect(marked('我剛下班')).toBe(true);
    expect(screen.queryByRole('button', { name: 'tag 雨音' })).toBeNull();
    fireEvent.click(row('我可以'));
    expect(input().value).toBe('@小莓果 一起嗎');
    send();
    expect(FakeSocket.last.chats).toMatchObject([{ mention_character_id: berry.sender.id }]);
  });

  it('刪掉「@名稱」後取消，之後自己輸入也不算', async () => {
    await openWith(peach);
    fireEvent.click(row('有人要一起解天空之城嗎？'));
    type('@白桃氣');
    expect(marked('有人要一起解天空之城嗎？')).toBe(false);
    send('@白桃氣泡 嗨');
    expect(FakeSocket.last.chats[0]).not.toHaveProperty('mention_character_id');
  });

  it('選取訊息的文字時不帶入', async () => {
    await openWith(peach);
    const text = within(log()).getByText('有人要一起解天空之城嗎？');
    window.getSelection()?.selectAllChildren(text);
    fireEvent.click(text, { detail: 1 });
    expect(input().value).toBe('');
    window.getSelection()?.removeAllRanges();
    fireEvent.click(text, { detail: 1 });
    expect(input().value).toBe('@白桃氣泡 ');
  });

  it('後端拒絕而退回文字時仍 tag 同一人', async () => {
    await openWith(peach);
    fireEvent.click(row('有人要一起解天空之城嗎？'));
    send('@白桃氣泡 我可以');
    reply({ op: 'error', code: 'SYSTEM_INTERNAL_ERROR', message: '' });
    expect(input().value).toBe('@白桃氣泡 我可以');
    expect(marked('有人要一起解天空之城嗎？')).toBe(true);
    send();
    expect(FakeSocket.last.chats.at(-1)).toMatchObject({ mention_character_id: peach.sender.id });
  });

  it('被 tag 時標示整則訊息，別人被 tag 時只強調名稱。對方改名後找不到文字時不強調', async () => {
    const to = (id: string, name: string) => ({ mention: { id, name } });
    await openWith(
      said(1, '@雨音 要一起嗎？', to(guest.character.id, '雨音')),
      said(2, '龍王 @小莓果 缺一', to('01a23ecd-aaaa-7000-8000-000000000002', '小莓果')),
      said(3, '@舊名字 在嗎', to(guest.character.id, '雨音')),
      said(4, '@雨音 手動輸入'),
    );
    const mentioned = () =>
      within(log())
        .getAllByRole('listitem')
        .filter((item) => item.hasAttribute('data-mentioned'))
        .map((item) => item.querySelector('p')?.textContent);
    expect(mentioned()).toEqual(['@雨音 要一起嗎？', '@舊名字 在嗎']);
    expect(Array.from(log().querySelectorAll('strong'), (item) => item.textContent)).toEqual([
      '@雨音',
      '@小莓果',
    ]);
  });
});

describe('核對發言角色', () => {
  it('送出時附上畫面顯示的角色', async () => {
    await openLobby();
    send('嗨');
    expect(FakeSocket.last.chats).toMatchObject([{ sender_character_id: guest.character.id }]);
  });

  it('其他分頁已切換角色時不送出，文字依序放回輸入框並重讀目前角色', async () => {
    const { state } = serveMember();
    await openLobby();
    send('第一則');
    send('第二則');
    type('還沒打完');
    state.me = { ...state.me, character: { ...roles.hoshino, ...roles.aoi } };
    reply({ op: 'error', code: 'MESSAGING_CHAT_SENDER_MISMATCH', message: '' }, 0);
    expect(input().value).toBe('第一則 第二則 還沒打完');
    expect(screen.getByRole('alert').textContent).toBe('目前角色已變更，請確認後重新傳送。');
    expect(rows()).toEqual([]);
    await within(screen.getByRole('banner')).findByText('青嵐');
    expect(input().value).toBe('第一則 第二則 還沒打完');
    send();
    expect(FakeSocket.last.chats.at(-1)).toMatchObject({ sender_character_id: roles.aoi.id });
  });
});

describe('傳送太頻繁', () => {
  it('倒數期間鎖定輸入框並標示未送出，結束後自動重送同一則，正在輸入的文字保留', async () => {
    await openLobby();
    send('第一則');
    accept(1);
    send('第二則');
    type('還沒打完');
    reply(LIMITED);
    expect(input().value).toBe('傳送太頻繁，4 秒後可再傳送');
    expect(input().readOnly).toBe(true);
    expect(button('送出').disabled).toBe(true);
    expect(rows().at(-1)).toBe('雨音｜Lv. 1 初心者｜未送出｜第二則');
    expect(screen.queryByRole('button', { name: /重送|刪除/ })).toBeNull();
    await advance(1000);
    expect(input().value).toBe('傳送太頻繁，3 秒後可再傳送');
    expect(FakeSocket.last.chats).toHaveLength(2);
    await advance(3000);
    expect(input().value).toBe('還沒打完');
    expect(input().readOnly).toBe(false);
    expect(button('送出').disabled).toBe(false);
    expect(rows().at(-1)).toBe('雨音｜Lv. 1 初心者｜傳送中｜第二則');
    const [, first, again] = FakeSocket.last.chats;
    expect(again?.client_msg_id).toBe(first?.client_msg_id);
    accept(2);
    await waitFor(() => {
      expect(rows().at(-1)).toBe('雨音｜Lv. 1 初心者｜20:50｜第二則');
    });
  });

  it('後端正在確認登入狀態時稍後重送，重送被限流也不顯示為傳送太頻繁', async () => {
    await openLobby();
    send('嗨');
    reply({ op: 'error', code: 'SYSTEM_SESSION_VERIFYING', message: '', retry_after: 1 });
    expect(input().value).toBe('');
    expect(rows()).toEqual(['雨音｜Lv. 1 初心者｜傳送中｜嗨']);
    await advance(1000);
    expect(FakeSocket.last.chats).toHaveLength(2);
    reply(LIMITED);
    expect(input().value).toBe('');
    expect(rows()).toEqual(['雨音｜Lv. 1 初心者｜傳送中｜嗨']);
    await advance(4000);
    expect(FakeSocket.last.chats).toHaveLength(3);
  });
});

describe('連線與身分改變', () => {
  it('沒有收到結果就斷線時，重連後以同一個 ID 重送，不重複顯示', async () => {
    await openLobby();
    send('嗨');
    const [first] = FakeSocket.last.chats;
    await reconnect();
    expect(FakeSocket.last.chats.map((frame) => frame.client_msg_id)).toEqual([
      first?.client_msg_id,
    ]);
    serveHistory(said(7, '嗨', { sender: guest.character }));
    accept(7);
    await advance(5000);
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
  });

  it('已送達但沒有收到結果時，重連後的重送被限流，也不重複顯示或鎖定', async () => {
    await openLobby();
    send('嗨');
    serveHistory(said(7, '嗨', { sender: guest.character }));
    await reconnect();
    reply(LIMITED);
    expect(rows()).toEqual(['雨音｜Lv. 1 初心者｜傳送中｜嗨']);
    expect(input().readOnly).toBe(false);
    // 重連後 5 秒內重讀歷史。這時還沒有收到重送的結果。
    await advance(5000);
    await waitFor(() => {
      expect(rows()).toEqual(['今天', '雨音｜Lv. 1 初心者｜20:46｜嗨']);
    });
    await advance(2000);
    expect(FakeSocket.last.chats).toHaveLength(2);
    accept(7);
    await advance(100);
    expect(rows()).toHaveLength(2);
  });

  it('離線時不能送出，文字保留。恢復後可以送出', async () => {
    await openLobby();
    type('晚點再說');
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(button('送出').disabled).toBe(true);
    expect(input().value).toBe('晚點再說');
    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    act(() => {
      FakeSocket.last.accept();
    });
    send();
    expect(FakeSocket.last.chats).toMatchObject([{ body: '晚點再說' }]);
  });

  it('身分改變時不以新的身分重送，文字放回輸入框並說明', async () => {
    await openLobby();
    send('第一則');
    send('第二則');
    reply(LIMITED);
    act(() => {
      emitSessionEvent('changed');
    });
    await advance(100);
    act(() => {
      FakeSocket.last.accept();
    });
    await advance(5000);
    expect(FakeSocket.opened.length).toBeGreaterThan(1);
    expect(FakeSocket.last.chats).toEqual([]);
    expect(rows()).toEqual([]);
    expect(input().value).toBe('第一則 第二則');
    expect(screen.getByRole('alert').textContent).toBe('身分已變更，請確認後重新傳送。');
  });

  it('切換目前角色時，還沒送出的訊息不會以另一個角色送出', async () => {
    const { change } = serveMember();
    await openLobby();
    send('嗨');
    reply(LIMITED);
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /星野凜/ }));
    fireEvent.click(await screen.findByRole('button', { name: /切換.*青嵐/ }));
    await waitFor(() => {
      expect(change).toHaveBeenCalledOnce();
      expect(input().value).toBe('嗨');
    });
    await advance(5000);
    expect(FakeSocket.last.chats).toHaveLength(1);
  });
});

describe('切換目前角色的請求進行中', () => {
  /** 開始切換到青嵐，回傳讓請求完成的函式。 */
  async function startSwitching() {
    const { change } = serveMember();
    let finish: (failed?: boolean) => void = () => undefined;
    const result = new Promise<boolean>((resolve) => {
      finish = (failed = false) => {
        resolve(failed);
      };
    });
    server.use(
      http.patch(base + '/me/session', async ({ request }) => {
        const body = (await request.json()) as { current_character_id: string };
        // 後端先完成切換，前端之後才收到結果。
        const response = change(body.current_character_id, null);
        return (await result) ? HttpResponse.error() : response;
      }),
    );
    await openLobby();
    send('第一則');
    reply(LIMITED);
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /星野凜/ }));
    fireEvent.click(await screen.findByRole('button', { name: /切換.*青嵐/ }));
    await waitFor(() => {
      expect(change).toHaveBeenCalledOnce();
      expect(input().value).toBe('第一則');
    });
    expect(button('送出').disabled).toBe(true);
    return finish;
  }

  it('不重送也不能送出，完成後以新角色送出', async () => {
    const finish = await startSwitching();
    await advance(5000);
    await reconnect();
    expect(FakeSocket.last.chats).toEqual([]);
    finish();
    await waitFor(() => {
      expect(button('送出').disabled).toBe(false);
    });
    send();
    expect(rows().at(-1)).toContain('青嵐');
    expect(FakeSocket.last.chats).toMatchObject([{ body: '第一則' }]);
  });

  it('請求失敗後就能送出，不等重讀目前角色', async () => {
    const finish = await startSwitching();
    const read = vi.fn(() => new Promise<never>(() => undefined));
    server.use(http.get(base + '/me', read));
    finish(true);
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(button('送出').disabled).toBe(false);
    });
    send();
    expect(input().value).toBe('');
    expect(FakeSocket.last.chats.at(-1)).toMatchObject({ body: '第一則' });
  });
});

describe('捲動', () => {
  /** jsdom 沒有排版，以固定的高度模擬可以捲動的清單。 */
  function layout() {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
  }
  function scrollTo(top: number) {
    log().scrollTop = top;
    fireEvent.scroll(log());
  }

  it('在最下方時跟著新訊息捲動。往上看舊訊息時不捲動，可以按「新訊息」回到最下方', async () => {
    layout();
    serveHistory(said(1, '一'));
    await openLobby();
    await waitFor(() => {
      expect(log().scrollTop).toBe(1000);
    });
    scrollTo(600);
    receive(said(2, '二'));
    await waitFor(() => {
      expect(log().scrollTop).toBe(1000);
    });
    expect(screen.queryByRole('button', { name: '新訊息' })).toBeNull();
    scrollTo(200);
    expect(screen.queryByRole('button', { name: '新訊息' })).toBeNull();
    receive(said(3, '三'));
    const back = await screen.findByRole('button', { name: '新訊息' });
    expect(log().scrollTop).toBe(200);
    fireEvent.click(back);
    expect(log().scrollTop).toBe(1000);
    scrollTo(600);
    expect(screen.queryByRole('button', { name: '新訊息' })).toBeNull();
  });

  it('往上看舊訊息時送出訊息，回到最下方', async () => {
    layout();
    serveHistory(said(1, '一'));
    await openLobby();
    scrollTo(200);
    send('嗨');
    expect(log().scrollTop).toBe(1000);
  });
});

describe('聊天面板', () => {
  it('手機切回房間再回到聊天時，輸入中的文字仍在', async () => {
    setWidth(390);
    serveHistory(said(1, '一'));
    await openApp('/');
    await screen.findByRole('heading', { name: '所有房間' });
    fireEvent.click(button('聊天'));
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    type('還沒打完');
    fireEvent.click(button('房間'));
    fireEvent.click(button('聊天'));
    expect(input().value).toBe('還沒打完');
  });

  it('手機沒有登入時，開啟聊天後才下載', async () => {
    setWidth(390);
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    const loaded = vi.fn();
    vi.doMock('./-community', (importOriginal) => {
      loaded();
      return importOriginal();
    });
    await openApp('/');
    await screen.findByRole('heading', { name: '所有房間' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '登入中' })).toBeNull();
    });
    await advance(1000);
    expect(loaded).not.toHaveBeenCalled();
    fireEvent.click(button('聊天'));
    expect(await screen.findByRole('log', { name: '大廳聊天訊息' })).toBeTruthy();
    expect(loaded).toHaveBeenCalledOnce();
    vi.doUnmock('./-community');
  });

  it('手機沒有登入時，開啟聊天後才讀取歷史並訂閱大廳', async () => {
    setWidth(390);
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    const read = serveHistory(said(1, '一'));
    await openApp('/');
    await screen.findByRole('heading', { name: '所有房間' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '登入中' })).toBeNull();
    });
    const before = FakeSocket.opened.at(-1);
    if (before && before.readyState !== FakeSocket.OPEN) {
      act(() => {
        before.accept();
      });
    }
    await advance(1000);
    expect(read).not.toHaveBeenCalled();
    expect(FakeSocket.opened.flatMap((socket) => socket.rooms('subscribe'))).not.toContain('lobby');
    fireEvent.click(button('聊天'));
    await screen.findByRole('log', { name: '大廳聊天訊息' });
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    const socket = FakeSocket.last;
    if (socket.readyState !== FakeSocket.OPEN) {
      act(() => {
        socket.accept();
      });
    }
    await waitFor(() => {
      expect(FakeSocket.opened.flatMap((item) => item.rooms('subscribe'))).toContain('lobby');
    });
  });

  it('旋轉螢幕而切換成手機或桌機版面時，輸入中的文字與等待中的訊息仍在', async () => {
    await openLobby();
    send('第一則');
    type('還沒打完');
    setWidth(390);
    fireEvent.click(button('聊天'));
    expect(input().value).toBe('還沒打完');
    setWidth(1024);
    expect(input().value).toBe('還沒打完');
    expect(rows()).toHaveLength(1);
    accept(1);
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
  });

  it('桌機預覽房間卡後收起，輸入中的文字與等待中的訊息仍在', async () => {
    // jsdom 沒有排版。給定捲動容器的高度，虛擬捲動才會算出可見的房間。
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
    server.use(
      publicRooms(() => HttpResponse.json({ items: [room(1, '炎魔速刷')], next_cursor: null })),
    );
    await openLobby();
    send('第一則');
    type('還沒打完');
    const card = await screen.findByRole('button', { name: /炎魔速刷/ });
    fireEvent.pointerEnter(card, { pointerType: 'mouse' });
    expect(await screen.findByRole('region', { name: '隊伍詳情' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: '傳訊息到大廳' })).toBeNull();
    fireEvent.pointerLeave(card, { pointerType: 'mouse' });
    await advance(1000);
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
    expect(input().value).toBe('還沒打完');
    expect(rows()).toHaveLength(1);
  });

  it('下載失敗時不影響大廳，可以重試', async () => {
    vi.doMock('./-community', () => {
      throw new Error('載入失敗');
    });
    await openApp('/');
    expect((await screen.findByText('無法載入聊天，請重試或重新整理頁面。')).role).toBe('alert');
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
    vi.doUnmock('./-community');
    fireEvent.click(button('重試'));
    expect(await screen.findByRole('log', { name: '大廳聊天訊息' })).toBeTruthy();
  });
});
