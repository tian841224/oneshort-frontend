import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionEvents, type SessionChannel, type SessionReason } from './session-events';

class FakeChannel implements SessionChannel {
  sent: unknown[] = [];
  private handler: ((data: unknown) => void) | null = null;
  postMessage(message: unknown) {
    this.sent.push(message);
  }
  listen(handler: (data: unknown) => void) {
    this.handler = handler;
  }
  receive(data: unknown) {
    this.handler?.(data);
  }
}

describe('createSessionEvents', () => {
  let channel: FakeChannel;
  let received: SessionReason[];

  beforeEach(() => {
    vi.useFakeTimers();
    channel = new FakeChannel();
    received = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setup() {
    const events = createSessionEvents({ createChannel: () => channel, windowMs: 100 });
    events.subscribe((reason) => received.push(reason));
    return events;
  }

  it('100 毫秒內多次 changed 在時間到時只通知一次', () => {
    const events = setup();

    events.emit('changed');
    events.emit('changed');
    events.emit('changed');
    expect(received).toEqual([]);

    vi.advanceTimersByTime(100);
    expect(received).toEqual(['changed']);
  });

  it('時間窗內較晚到的 changed（例如登入回應的標頭）不會被丟掉，通知在它之後才發出', () => {
    const events = setup();

    events.emit('changed');
    vi.advanceTimersByTime(50);
    events.emit('changed', { broadcast: true });
    expect(received).toEqual([]);

    vi.advanceTimersByTime(50);
    expect(received).toEqual(['changed']);
  });

  it('同一個時間窗內同時有 changed 與 expired 時只通知一次 expired', () => {
    const events = setup();

    events.emit('changed');
    events.emit('expired');
    events.emit('changed');
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['expired']);
  });

  it('同一個時間窗內同時有 changed 與 member-required 時，先通知重讀身分再要求會員身分', () => {
    const events = setup();

    events.emit('member-required');
    events.emit('changed');
    events.emit('member-required');
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['changed', 'member-required']);
  });

  it('已要求重新登入時不再通知 member-required', () => {
    const events = setup();

    events.emit('member-required');
    events.emit('expired');
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['expired']);
  });

  it.each([
    ['changed', true],
    ['expired', true],
    ['member-required', false],
  ] as const)('等待通知 %s 時，身分是否尚待確認：%s', (reason, pending) => {
    const events = setup();

    events.emit(reason);
    expect(events.isPending()).toBe(pending);
    vi.advanceTimersByTime(100);
    expect(events.isPending()).toBe(false);
  });

  it('時間窗結束後的事件另外通知', () => {
    const events = setup();

    events.emit('changed');
    vi.advanceTimersByTime(100);
    events.emit('changed');
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['changed', 'changed']);
  });

  it('等待身分通知時，到通知送達後才完成，不改變身分的通知不需要等待', async () => {
    const events = setup();
    const done = vi.fn();

    events.emit('member-required');
    await events.settled().then(done);
    expect(done).toHaveBeenCalledTimes(1);

    events.emit('changed');
    void events.settled().then(() => {
      done([...received]);
    });
    await vi.advanceTimersByTimeAsync(99);
    expect(done).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenLastCalledWith(['changed', 'member-required']);
  });

  it('標頭觸發的 changed 立刻廣播給其他分頁，內容只有變更訊號', () => {
    const events = setup();

    events.emit('changed', { broadcast: true });

    expect(channel.sent).toEqual([{ type: 'changed' }]);
  });

  it('沒有要求廣播的 changed 與 expired 不送出跨分頁訊息', () => {
    const events = setup();

    events.emit('changed');
    events.emit('expired');
    vi.advanceTimersByTime(100);

    expect(channel.sent).toEqual([]);
  });

  it('收到其他分頁的變更訊號時立即標示待處理，合併後通知 changed 且不再轉送', () => {
    const events = setup();

    expect(events.isPending()).toBe(false);
    channel.receive({ type: 'changed' });
    expect(events.isPending()).toBe(true);
    vi.advanceTimersByTime(99);
    expect(events.isPending()).toBe(true);
    expect(received).toEqual([]);
    vi.advanceTimersByTime(1);

    expect(events.isPending()).toBe(false);
    expect(received).toEqual(['changed']);
    expect(channel.sent).toEqual([]);
  });

  it('忽略格式不符的跨分頁訊息', () => {
    const events = setup();

    channel.receive({ type: 'expired' });
    channel.receive('changed');
    channel.receive(null);
    expect(events.isPending()).toBe(false);
    vi.advanceTimersByTime(100);

    expect(received).toEqual([]);
  });

  it('取消訂閱後不再收到通知', () => {
    const events = createSessionEvents({ createChannel: () => channel, windowMs: 100 });
    const unsubscribe = events.subscribe((reason) => received.push(reason));

    unsubscribe();
    events.emit('changed');
    vi.advanceTimersByTime(100);

    expect(received).toEqual([]);
  });

  it('瀏覽器不支援 BroadcastChannel 時仍可在本分頁通知', () => {
    const events = createSessionEvents({ createChannel: () => null, windowMs: 100 });
    events.subscribe((reason) => received.push(reason));

    events.emit('changed', { broadcast: true });
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['changed']);
  });
});
