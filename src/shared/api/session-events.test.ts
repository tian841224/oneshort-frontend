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

  it('時間窗結束後的事件另外通知', () => {
    const events = setup();

    events.emit('changed');
    vi.advanceTimersByTime(100);
    events.emit('changed');
    vi.advanceTimersByTime(100);

    expect(received).toEqual(['changed', 'changed']);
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
