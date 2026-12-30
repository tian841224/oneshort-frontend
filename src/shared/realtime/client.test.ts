import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../../mocks/fake-socket';
import { createRealtimeClient, wsUrlFrom } from './client';

const url = 'wss://api.example.test/ws';

function setup({
  random = 0.5,
  isOnline = () => true,
  isVisible = () => true,
  isIdentityChanging = () => false,
}: Partial<Options> = {}) {
  const onExpired = vi.fn();
  const client = createRealtimeClient({
    url,
    createSocket: (address) => new FakeSocket(address) as unknown as WebSocket,
    onExpired,
    random: () => random,
    isOnline,
    isVisible,
    isIdentityChanging,
  });
  return { client, onExpired };
}

interface Options {
  random: number;
  isOnline: () => boolean;
  isVisible: () => boolean;
  isIdentityChanging: () => boolean;
}

/** 連續失敗指定次數，每次都等到下一次重連。 */
function fail(times: number, code?: number) {
  for (let count = 0; count < times; count++) {
    FakeSocket.last.drop(code);
    vi.advanceTimersByTime(60_000);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.opened = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe('連線', () => {
  it('啟動後連到指定網址，停止後關閉且不再重連', () => {
    const { client } = setup();
    const stop = client.start();
    expect(FakeSocket.last.url).toBe(url);
    FakeSocket.last.accept();
    const socket = FakeSocket.last;
    stop();
    expect(socket.readyState).toBe(FakeSocket.CLOSED);
    socket.drop();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.opened).toHaveLength(1);
  });

  it('停止後重新啟動視為第一次連線，不沿用先前的失敗次數、暫停狀態與重讀', () => {
    const { client } = setup({ random: 1 });
    const refresh = vi.fn();
    client.onRefresh(refresh);
    const stop = client.start();
    fail(5);
    expect(client.isPaused()).toBe(true);
    stop();
    expect(client.isPaused()).toBe(false);
    client.start();
    FakeSocket.last.accept();
    vi.advanceTimersByTime(5000);
    expect(refresh).not.toHaveBeenCalled();
    FakeSocket.last.drop();
    const attempts = FakeSocket.opened.length;
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.opened).toHaveLength(attempts + 1);
  });

  it('斷線後逐次加長等待再重連，最長 30 秒', () => {
    const { client } = setup({ random: 1 });
    client.start();
    for (const seconds of [1, 2, 4, 8, 16, 30, 30]) {
      const attempts = FakeSocket.opened.length;
      FakeSocket.last.drop();
      vi.advanceTimersByTime(seconds * 1000 - 1);
      expect(FakeSocket.opened).toHaveLength(attempts);
      vi.advanceTimersByTime(1);
      expect(FakeSocket.opened).toHaveLength(attempts + 1);
    }
  });

  it('重連等待加入隨機量，至少是該次上限的一半', () => {
    const { client } = setup({ random: 0 });
    client.start();
    FakeSocket.last.drop();
    vi.advanceTimersByTime(499);
    expect(FakeSocket.opened).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it.each([1001, 1006, 1009, 1013, 4429])('以 %i 關閉時退避後重連，不視為登入失效', (code) => {
    const { client, onExpired } = setup();
    client.start();
    FakeSocket.last.accept();
    FakeSocket.last.drop(code);
    expect(FakeSocket.opened).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.opened).toHaveLength(2);
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('穩定連線一段時間後才斷線時，重新從最短的等待開始', () => {
    const { client } = setup({ random: 1 });
    client.start();
    fail(3);
    FakeSocket.last.accept();
    vi.advanceTimersByTime(10_000);
    FakeSocket.last.drop();
    const attempts = FakeSocket.opened.length;
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.opened).toHaveLength(attempts + 1);
  });

  it('穩定連線後主動換一條連線，之後失敗時重新從最短的等待開始', () => {
    const { client } = setup({ random: 1 });
    client.start();
    fail(4);
    FakeSocket.last.accept();
    vi.advanceTimersByTime(10_000);
    client.reconnect();
    FakeSocket.last.drop();
    expect(client.isPaused()).toBe(false);
    const attempts = FakeSocket.opened.length;
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.opened).toHaveLength(attempts + 1);
  });

  it('被取代的舊連線之後才關閉或收到訊息，都不影響目前連線', () => {
    const { client } = setup();
    const received = vi.fn();
    client.on('system.online_count', received);
    client.start();
    const old = FakeSocket.last;
    old.accept();
    client.reconnect();
    expect(old.readyState).toBe(FakeSocket.CLOSED);
    expect(FakeSocket.opened).toHaveLength(2);
    old.emit('system.online_count', { online_count: 3 });
    old.drop(4401);
    vi.advanceTimersByTime(60_000);
    expect(received).not.toHaveBeenCalled();
    expect(FakeSocket.opened).toHaveLength(2);
  });
});

describe('登入失效', () => {
  it('以 4401 關閉時通知登入失效一次，並退避後重連', () => {
    const { client, onExpired } = setup({ random: 1 });
    client.start();
    FakeSocket.last.accept();
    FakeSocket.last.drop(4401);
    expect(onExpired).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(999);
    expect(FakeSocket.opened).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it('4401 引發的身分變更不會提早重連，連續 4401 時等待逐次加長', () => {
    const { client } = setup({ random: 1 });
    client.start();
    for (const seconds of [1, 2, 4]) {
      const attempts = FakeSocket.opened.length;
      FakeSocket.last.accept();
      FakeSocket.last.drop(4401);
      client.reconnect();
      vi.advanceTimersByTime(seconds * 1000 - 1);
      expect(FakeSocket.opened).toHaveLength(attempts);
      vi.advanceTimersByTime(1);
      expect(FakeSocket.opened).toHaveLength(attempts + 1);
    }
  });

  it('其他原因等待重連時身分變更，立即以新身分連線', () => {
    const { client } = setup();
    client.start();
    fail(4);
    FakeSocket.last.drop();
    const attempts = FakeSocket.opened.length;
    client.reconnect();
    expect(FakeSocket.opened).toHaveLength(attempts + 1);
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.opened).toHaveLength(attempts + 1);
  });

  it('尚未啟動時不因身分變更而連線', () => {
    const { client } = setup();
    client.reconnect();
    client.resume();
    expect(FakeSocket.opened).toHaveLength(0);
  });
});

describe('連續失敗', () => {
  it('連續失敗 5 次後標示暫停，重新連上後恢復', () => {
    const { client } = setup();
    const changed = vi.fn();
    client.onPausedChange(changed);
    client.start();
    fail(4);
    expect(client.isPaused()).toBe(false);
    fail(1);
    expect(client.isPaused()).toBe(true);
    expect(changed).toHaveBeenCalledOnce();
    FakeSocket.last.accept();
    expect(client.isPaused()).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('每次剛連上就以 4429 關閉，也算連續失敗', () => {
    const { client } = setup();
    client.start();
    for (let count = 0; count < 5; count++) {
      FakeSocket.last.accept();
      fail(1, 4429);
    }
    expect(client.isPaused()).toBe(true);
  });

  it('暫停後分頁在背景時不再重連，回到前景立即再試', () => {
    let visible = true;
    const { client } = setup({ isVisible: () => visible });
    client.start();
    fail(4);
    visible = false;
    fail(1);
    const attempts = FakeSocket.opened.length;
    vi.advanceTimersByTime(600_000);
    expect(FakeSocket.opened).toHaveLength(attempts);
    visible = true;
    client.resume();
    expect(FakeSocket.opened).toHaveLength(attempts + 1);
  });

  it('暫停後才移到背景時，也不再重連', () => {
    let visible = true;
    const { client } = setup({ isVisible: () => visible });
    client.start();
    fail(4);
    FakeSocket.last.drop();
    const attempts = FakeSocket.opened.length;
    visible = false;
    vi.advanceTimersByTime(600_000);
    expect(FakeSocket.opened).toHaveLength(attempts);
  });

  it('離線時不嘗試連線也不累計失敗，恢復連線後立即重連', () => {
    let online = true;
    const { client } = setup({ isOnline: () => online });
    client.start();
    FakeSocket.last.accept();
    online = false;
    FakeSocket.last.drop();
    vi.advanceTimersByTime(600_000);
    client.resume();
    expect(FakeSocket.opened).toHaveLength(1);
    expect(client.isPaused()).toBe(false);
    online = true;
    client.reconnect();
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it('已連線或正在連線時回到前景，不另開連線', () => {
    const { client } = setup();
    client.start();
    client.resume();
    FakeSocket.last.accept();
    client.resume();
    expect(FakeSocket.opened).toHaveLength(1);
  });
});

describe('房間訂閱', () => {
  it('同一個房間只訂閱一次，最後一個使用者離開才退訂', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const first = client.subscribe('parties:public');
    const second = client.subscribe('parties:public');
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['parties:public']);
    first();
    first();
    expect(FakeSocket.last.rooms('unsubscribe')).toEqual([]);
    second();
    expect(FakeSocket.last.rooms('unsubscribe')).toEqual(['parties:public']);
  });

  it('連上前登記的房間在連上後送出，已離開的不送', () => {
    const { client } = setup();
    client.subscribe('lobby');
    client.subscribe('parties:public')();
    client.start();
    FakeSocket.last.accept();
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['lobby']);
    expect(FakeSocket.last.rooms('unsubscribe')).toEqual([]);
  });

  it('重連後重新訂閱仍在使用的房間', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    client.subscribe('lobby');
    client.subscribe('party:1')();
    fail(1);
    FakeSocket.last.accept();
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['lobby']);
  });

  it('房間第一次訂閱成功時通知，重連後重新訂閱不再通知', () => {
    const { client } = setup();
    const joined = vi.fn();
    client.onJoined(joined);
    const leave = client.subscribe('parties:public');
    client.start();
    function reply(op: string) {
      FakeSocket.last.receive({ op, ref: FakeSocket.last.sent.at(-1)?.ref });
    }
    FakeSocket.last.accept();
    expect(joined).not.toHaveBeenCalled();
    reply('error');
    expect(joined).not.toHaveBeenCalled();
    fail(1);
    FakeSocket.last.accept();
    reply('ack');
    expect(joined.mock.calls).toEqual([['parties:public']]);
    fail(1);
    FakeSocket.last.accept();
    reply('ack');
    expect(joined).toHaveBeenCalledTimes(1);
    leave();
    client.subscribe('parties:public');
    reply('ack');
    expect(joined).toHaveBeenCalledTimes(2);
  });

  it('訂閱成功的回覆到達前已離開房間時不通知', () => {
    const { client } = setup();
    const joined = vi.fn();
    client.onJoined(joined);
    client.start();
    FakeSocket.last.accept();
    const leave = client.subscribe('parties:public');
    const { ref } = FakeSocket.last.sent[0] ?? {};
    leave();
    FakeSocket.last.receive({ op: 'ack', ref });
    expect(joined).not.toHaveBeenCalled();
  });

  it('訂閱被要求稍後再試時，等指定秒數後只重送該房間', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    client.subscribe('party:1');
    client.subscribe('party:2');
    const socket = FakeSocket.last;
    const [first, second] = socket.sent;
    socket.receive({ op: 'ack', ref: first?.ref });
    socket.receive({
      op: 'error',
      ref: second?.ref,
      code: 'REQUEST_RATE_LIMITED',
      message: '請稍後再試',
      retry_after: 3,
    });
    vi.advanceTimersByTime(2999);
    expect(socket.rooms('subscribe')).toEqual(['party:1', 'party:2']);
    vi.advanceTimersByTime(1);
    expect(socket.rooms('subscribe')).toEqual(['party:1', 'party:2', 'party:2']);
    expect(FakeSocket.opened).toHaveLength(1);
  });

  it('等待重送期間離開房間或換了連線，不再重送', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const leave = client.subscribe('party:1');
    client.subscribe('party:2');
    const socket = FakeSocket.last;
    for (const { ref } of [...socket.sent]) {
      socket.receive({
        op: 'error',
        ref,
        code: 'SYSTEM_SESSION_VERIFYING',
        message: '',
        retry_after: 5,
      });
    }
    leave();
    client.reconnect();
    FakeSocket.last.accept();
    vi.advanceTimersByTime(5000);
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['party:2']);
  });

  it('沒有訂閱資格時不重試', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    client.subscribe('party:1');
    FakeSocket.last.receive({
      op: 'error',
      ref: FakeSocket.last.sent[0]?.ref,
      code: 'ACCESS_FORBIDDEN',
      message: '',
    });
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['party:1']);
  });

  it.each([
    [{ room: 'party:1' }, ['party:1:chat', 'guild:9', 'party:12']],
    [{ rooms: ['party:1', 'party:1:chat'] }, ['guild:9', 'party:12']],
    [{ room_prefixes: ['party:1'] }, ['guild:9']],
    [{ room: 'guild:9', rooms: ['party:12'], room_prefixes: ['party:1:'] }, ['party:1']],
  ])('收回訂閱 %j 後，重連時只訂閱其餘房間', (data, remaining) => {
    const { client } = setup();
    const revoked = vi.fn();
    client.on('subscription.revoked', revoked);
    client.start();
    FakeSocket.last.accept();
    for (const room of ['party:1', 'party:1:chat', 'guild:9', 'party:12']) client.subscribe(room);
    FakeSocket.last.emit('subscription.revoked', data, 'account:1');
    expect(revoked).toHaveBeenCalledOnce();
    fail(1);
    FakeSocket.last.accept();
    expect(FakeSocket.last.rooms('subscribe')).toEqual(remaining);
  });

  it('收回後重新訂閱同一個房間，先前的使用者離開不影響新的訂閱', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const old = client.subscribe('party:1');
    FakeSocket.last.emit('subscription.revoked', { room: 'party:1' }, 'account:1');
    client.subscribe('party:1');
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['party:1', 'party:1']);
    old();
    expect(FakeSocket.last.rooms('unsubscribe')).toEqual([]);
  });
});

describe('重新同步', () => {
  it('第一次就連上時不重讀，重連後在 0 至 5 秒內重讀一次', () => {
    const { client } = setup({ random: 1 });
    const refresh = vi.fn();
    client.onRefresh(refresh);
    client.start();
    FakeSocket.last.accept();
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
    fail(1);
    FakeSocket.last.accept();
    vi.advanceTimersByTime(4999);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('前幾次失敗、之後才第一次連上時也重讀', () => {
    const { client } = setup({ random: 0 });
    const refresh = vi.fn();
    client.onRefresh(refresh);
    client.start();
    fail(2);
    FakeSocket.last.accept();
    vi.advanceTimersByTime(0);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('收到 system.resync 時立即重新訂閱，再隨機延遲後重讀，期間重複收到只重讀一次', () => {
    const { client } = setup({ random: 0.5 });
    const refresh = vi.fn();
    client.onRefresh(refresh);
    client.start();
    FakeSocket.last.accept();
    client.subscribe('party:1');
    FakeSocket.last.emit('system.resync');
    FakeSocket.last.emit('system.resync');
    expect(FakeSocket.last.rooms('subscribe')).toEqual(['party:1', 'party:1', 'party:1']);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2500);
    expect(refresh).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('停止後不再執行等待中的重讀', () => {
    const { client } = setup({ random: 1 });
    const refresh = vi.fn();
    client.onRefresh(refresh);
    const stop = client.start();
    FakeSocket.last.accept();
    FakeSocket.last.emit('system.resync');
    stop();
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('事件分派', () => {
  it('只交給登記該類型的處理器，取消登記後不再收到', () => {
    const { client } = setup();
    const online = vi.fn();
    const other = vi.fn();
    const off = client.on('system.online_count', online);
    client.on('system.announcements.changed', other);
    client.start();
    FakeSocket.last.accept();
    FakeSocket.last.emit('system.online_count', { online_count: 12 });
    expect(online).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'system.online_count', data: { online_count: 12 } }),
    );
    expect(other).not.toHaveBeenCalled();
    off();
    FakeSocket.last.emit('system.online_count', { online_count: 13 });
    expect(online).toHaveBeenCalledOnce();
  });

  it('略過無法解析或不認得的訊息，之後仍正常收到事件', () => {
    const { client } = setup();
    const online = vi.fn();
    client.on('system.online_count', online);
    client.start();
    FakeSocket.last.accept();
    FakeSocket.last.dispatchEvent(new MessageEvent('message', { data: '不是 JSON' }));
    FakeSocket.last.receive(null);
    FakeSocket.last.receive({ op: 'ack', ref: '不存在' });
    FakeSocket.last.emit('future.event');
    FakeSocket.last.emit('system.online_count', { online_count: 1 });
    expect(online).toHaveBeenCalledOnce();
  });
});

describe('連線網址', () => {
  it('取自環境變數，沒有設定時直接報錯', () => {
    expect(wsUrlFrom({ VITE_WS_URL: url })).toBe(url);
    expect(() => wsUrlFrom({})).toThrow('VITE_WS_URL');
  });
});

describe('聊天訊息', () => {
  const message = {
    room: 'lobby',
    client_msg_id: '01a23ecd-0001-7000-8000-000000000001',
    body: '嗨',
  };
  const ack = { message_id: '7', created_at: '2026-12-24T08:00:00Z' };

  function reply(frame: { ref?: string } | undefined, body: object) {
    FakeSocket.last.receive({ ref: frame?.ref, ...body });
  }

  it('重連成功與重新同步時先通知呼叫端，能在重新訂閱和重送以前暫停私人房間', () => {
    const { client } = setup();
    const stop = client.subscribe('guild:9');
    const cancel = client.sendChat({ ...message, room: 'guild:9' }, vi.fn());
    const reset = vi.fn(() => {
      stop();
      cancel();
    });
    client.onReset(reset);
    client.start();
    FakeSocket.last.accept();
    expect(reset).not.toHaveBeenCalled();
    expect(FakeSocket.last.chats).toHaveLength(1);
    fail(1);
    FakeSocket.last.accept();
    expect(reset).toHaveBeenCalledOnce();
    expect(FakeSocket.last.rooms('subscribe')).toEqual([]);
    expect(FakeSocket.last.chats).toEqual([]);
    FakeSocket.last.emit('system.resync');
    expect(reset).toHaveBeenCalledTimes(2);
  });

  it('撤銷房間時一併停止待確認與稍後重送的訊息，不影響其他房間', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const pending = vi.fn();
    client.sendChat({ ...message, room: 'guild:9' }, pending);
    client.sendChat({ ...message, room: 'guild:10' }, pending);
    client.sendChat(message, vi.fn());
    const [first, second] = FakeSocket.last.chats;
    reply(first, { op: 'error', code: 'SYSTEM_SESSION_VERIFYING', message: '', retry_after: 2 });
    FakeSocket.last.emit('subscription.revoked', { room_prefixes: ['guild:'] });
    reply(second, { op: 'ack', data: ack });
    expect(pending).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(FakeSocket.last.chats).toHaveLength(3);
    fail(1);
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toMatchObject([message]);
  });

  it('公會會籍待確認時保留重送期限，重複暫停或恢復都只送一次', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const result = vi.fn();
    const guild = { ...message, room: 'guild:9' };
    const delivery = client.sendChat(guild, result);
    const [first] = FakeSocket.last.chats;
    delivery.pause();
    delivery.pause();
    delivery.resume();
    delivery.resume();
    reply(first, { op: 'ack', data: ack });
    expect(result).not.toHaveBeenCalled();
    expect(FakeSocket.last.chats).toMatchObject([guild, guild]);
    reply(FakeSocket.last.chats[1], {
      op: 'error',
      code: 'REQUEST_RATE_LIMITED',
      message: '',
      retry_after: 4,
    });
    expect(result).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    delivery.pause();
    vi.advanceTimersByTime(1000);
    delivery.resume();
    vi.advanceTimersByTime(1999);
    expect(FakeSocket.last.chats).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.last.chats).toMatchObject([guild, guild, guild]);
    reply(FakeSocket.last.chats[2], { op: 'ack', data: ack });
    expect(result).toHaveBeenCalledOnce();
    delivery.pause();
    delivery.resume();
    expect(FakeSocket.last.chats).toHaveLength(3);
  });

  it('公會待送訊息在連上前暫停，恢復後才第一次送出，被限流仍通知呼叫端', () => {
    const { client } = setup();
    client.start();
    const result = vi.fn();
    const delivery = client.sendChat({ ...message, room: 'guild:9' }, result);
    delivery.pause();
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toHaveLength(0);
    delivery.resume();
    expect(FakeSocket.last.chats).toHaveLength(1);
    reply(FakeSocket.last.chats[0], {
      op: 'error',
      code: 'REQUEST_RATE_LIMITED',
      message: '',
      retry_after: 4,
    });
    expect(result.mock.lastCall?.[0]).toMatchObject({
      code: 'REQUEST_RATE_LIMITED',
      retry_after: 4,
    });
  });

  it.each(['取消', '撤銷訂閱'])('公會訊息暫停時%s，恢復或到期都不會再送', (reason) => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const result = vi.fn();
    const room = 'guild:9';
    const delivery = client.sendChat({ ...message, room }, result);
    reply(FakeSocket.last.chats[0], {
      op: 'error',
      code: 'SYSTEM_SESSION_VERIFYING',
      message: '',
      retry_after: 4,
    });
    delivery.pause();
    if (reason === '取消') delivery();
    else FakeSocket.last.emit('subscription.revoked', { room });
    delivery.resume();
    vi.advanceTimersByTime(5000);
    expect(FakeSocket.last.chats).toHaveLength(1);
    expect(result).not.toHaveBeenCalled();
  });

  it('送出後以 ref 對應結果，只通知一次', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const first = vi.fn();
    const second = vi.fn();
    client.sendChat(message, first);
    client.sendChat({ ...message, client_msg_id: '2', body: '在嗎' }, second);
    const [one, two] = FakeSocket.last.chats;
    expect(one).toEqual({ op: 'chat.send', ref: one?.ref, ...message });
    reply(two, { op: 'error', code: 'REQUEST_RATE_LIMITED', message: '', retry_after: 4 });
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.lastCall?.[0]).toMatchObject({ op: 'error', retry_after: 4 });
    reply(one, { op: 'ack', data: ack });
    reply(one, { op: 'ack', data: ack });
    expect(first).toHaveBeenCalledOnce();
    expect(first.mock.lastCall?.[0]).toMatchObject({ op: 'ack', data: ack });
  });

  it('還沒連上時先保留，連上後才送出', () => {
    const { client } = setup();
    client.start();
    client.sendChat(message, vi.fn());
    expect(FakeSocket.last.sent).toEqual([]);
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toMatchObject([message]);
  });

  it('沒有收到結果就斷線時，重連後以同一個 ID 重送，已有結果的不重送', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const done = vi.fn();
    const waiting = vi.fn();
    client.sendChat({ ...message, client_msg_id: '2' }, done);
    client.sendChat(message, waiting);
    const stale = FakeSocket.last;
    const [first, second] = stale.chats;
    reply(first, { op: 'ack', data: ack });
    stale.drop();
    vi.advanceTimersByTime(1000);
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toMatchObject([message]);
    stale.receive({ op: 'ack', ref: second?.ref, data: ack });
    expect(waiting).not.toHaveBeenCalled();
    reply(FakeSocket.last.chats[0], { op: 'ack', data: ack });
    expect(waiting).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledOnce();
  });

  it('重連後的重送因先前已送出而被限流時，等待後再重送，不通知呼叫端', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const result = vi.fn();
    client.sendChat(message, result);
    FakeSocket.last.drop();
    vi.advanceTimersByTime(1000);
    FakeSocket.last.accept();
    const limited = { op: 'error', code: 'REQUEST_RATE_LIMITED', message: '', retry_after: 4 };
    reply(FakeSocket.last.chats[0], limited);
    expect(result).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3999);
    expect(FakeSocket.last.chats).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.last.chats).toMatchObject([message, message]);
    reply(FakeSocket.last.chats[1], { op: 'ack', data: ack });
    expect(result).toHaveBeenCalledOnce();
    expect(result.mock.lastCall?.[0]).toMatchObject({ op: 'ack', data: ack });
  });

  it('後端暫時無法確認身分時，等待後以同一個 ID 重送。之後被限流也繼續等待', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const result = vi.fn();
    const cancel = client.sendChat(message, result);
    const verifying = { op: 'error', code: 'SYSTEM_SESSION_VERIFYING', message: '' };
    reply(FakeSocket.last.chats[0], { ...verifying, retry_after: 1 });
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.last.chats).toMatchObject([message, message]);
    const limited = { op: 'error', code: 'REQUEST_RATE_LIMITED', message: '', retry_after: 4 };
    reply(FakeSocket.last.chats[1], limited);
    expect(result).not.toHaveBeenCalled();
    cancel();
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.last.chats).toHaveLength(2);
  });

  it('等待重送期間重連時立即重送，之後不會再多送一次', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    client.sendChat(message, vi.fn());
    const verifying = { op: 'error', code: 'SYSTEM_SESSION_VERIFYING', message: '' };
    reply(FakeSocket.last.chats[0], { ...verifying, retry_after: 10 });
    FakeSocket.last.drop();
    vi.advanceTimersByTime(1000);
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toHaveLength(1);
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.last.chats).toHaveLength(1);
  });

  it('後端要求重新同步時，仍收得到先前送出的結果', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    client.subscribe('lobby');
    const result = vi.fn();
    client.sendChat(message, result);
    FakeSocket.last.emit('system.resync');
    reply(FakeSocket.last.chats[0], { op: 'ack', data: ack });
    expect(result).toHaveBeenCalledOnce();
  });

  it('放棄等待後不再重送，也不再通知結果', () => {
    const { client } = setup();
    client.start();
    FakeSocket.last.accept();
    const result = vi.fn();
    const cancel = client.sendChat(message, result);
    cancel();
    reply(FakeSocket.last.chats[0], { op: 'ack', data: ack });
    expect(result).not.toHaveBeenCalled();
    client.reconnect();
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toEqual([]);
  });

  it('身分正在更換時先保留，換好連線後才送出', () => {
    let changing = true;
    const { client } = setup({ isIdentityChanging: () => changing });
    client.start();
    FakeSocket.last.accept();
    client.sendChat(message, vi.fn());
    expect(FakeSocket.last.chats).toEqual([]);
    changing = false;
    client.reconnect();
    FakeSocket.last.accept();
    expect(FakeSocket.last.chats).toMatchObject([message]);
  });
});
