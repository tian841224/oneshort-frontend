import { ApiError } from './errors';

/**
 * session 事件：`changed` 讓身分重讀並重建 WebSocket，`expired` 另外開啟登入對話框。
 * `member-required` 表示身分仍有效但不是會員，只開啟登入對話框。
 * 本模組只負責發出與跨分頁傳遞，不認得任何查詢鍵；身分由 identity 處理，連線由 shared/realtime 處理。
 */
export type SessionReason = 'changed' | 'expired' | 'member-required';
export type SessionListener = (reason: SessionReason) => void;
export type SessionEmitter = (reason: SessionReason, options?: { broadcast?: boolean }) => void;

/** 跨分頁通道；預設包裝 BroadcastChannel，測試時替換。 */
export interface SessionChannel {
  postMessage(message: unknown): void;
  listen(handler: (data: unknown) => void): void;
}

const CHANNEL_NAME = 'oneshort-session';

/** 同源分頁共用 Cookie。需要核對帳號的寫入從核對到送出都不能穿插登入或登出。 */
export function withSessionLock<T>(run: () => Promise<T>) {
  // 若排隊，輪到這個分頁時 Cookie 可能已換成另一個帳號。
  return navigator.locks.request(CHANNEL_NAME, { ifAvailable: true }, (lock) => {
    if (!lock) throw new ApiError({ status: 0, detail: '其他分頁正在處理操作，請稍後再試。' });
    return run();
  });
}

// 跨分頁訊息只帶「已變更」，不帶任何身分資料。
const CHANGED_MESSAGE = { type: 'changed' } as const;

function defaultChannel(): SessionChannel | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  const channel = new BroadcastChannel(CHANNEL_NAME);
  return {
    postMessage: (message) => {
      channel.postMessage(message);
    },
    listen: (handler) => {
      channel.onmessage = (event: MessageEvent) => {
        handler(event.data);
      };
    },
  };
}

export function createSessionEvents({
  createChannel = defaultChannel,
  windowMs = 100,
}: {
  createChannel?: () => SessionChannel | null;
  windowMs?: number;
} = {}) {
  const listeners = new Set<SessionListener>();
  let pending: Set<SessionReason> | null = null;
  let flushed: Promise<void> | undefined;
  let channel: SessionChannel | null | undefined;

  // 同時多個請求失效時只處理一次：第一個事件開始計時，時間到才通知，期間的事件都併進這一次。
  // 有 expired 就只通知 expired（identity 處理 expired 時也會讓身分重讀並開啟登入），所以 /me 只失效一次。
  // 等到時間窗結束才通知，較晚到的登入回應標頭也會包含在內，重讀時已經是新的 session。
  function schedule(reason: SessionReason) {
    if (pending) {
      pending.add(reason);
      return;
    }
    pending = new Set([reason]);
    const deliver = () => {
      const reasons = pending;
      pending = null;
      const merged = (['changed', 'member-required'] as const).filter((item) => reasons?.has(item));
      for (const listener of listeners) {
        if (reasons?.has('expired')) listener('expired');
        else merged.forEach(listener);
      }
    };
    flushed = new Promise((resolve) => {
      setTimeout(() => {
        // 等待的程式在這次通知全部送達後才會繼續。
        resolve();
        deliver();
      }, windowMs);
    });
  }

  function getChannel() {
    if (channel === undefined) {
      channel = createChannel();
      if (channel) {
        channel.listen((data) => {
          if (
            typeof data === 'object' &&
            data !== null &&
            'type' in data &&
            data.type === 'changed'
          ) {
            // 其他分頁傳來的通知不再轉送，避免分頁之間互相回送。
            schedule('changed');
          }
        });
      }
    }
    return channel;
  }

  const emit: SessionEmitter = (reason, options = {}) => {
    if (options.broadcast && reason === 'changed') {
      getChannel()?.postMessage(CHANGED_MESSAGE);
    }
    schedule(reason);
  };

  /** 身分即將重讀，目前的查詢結果不能用來授權操作。member-required 不改變身分，不需要等待。 */
  function isPending() {
    return pending !== null && (pending.has('changed') || pending.has('expired'));
  }

  return {
    emit,
    isPending,
    /** 等到改變身分的通知都已送達，這時身分已開始重讀。 */
    settled: async () => {
      while (isPending()) await flushed;
    },
    subscribe(listener: SessionListener) {
      getChannel();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const sessionEvents = createSessionEvents();

export const emitSessionEvent: SessionEmitter = sessionEvents.emit;
export const isSessionEventPending = sessionEvents.isPending;
export const sessionEventSettled = sessionEvents.settled;
export function onSessionEvent(listener: SessionListener) {
  return sessionEvents.subscribe(listener);
}

/** 給 shared/realtime 在 WebSocket 以 4401 關閉時呼叫；不廣播，其他分頁各自會收到 4401。 */
export function notifySessionChanged() {
  sessionEvents.emit('changed');
}

/** 給 shared/realtime 在使用者送出的訊息被拒為未登入時呼叫，比照寫入請求開啟登入。 */
export function notifySessionExpired() {
  sessionEvents.emit('expired');
}
