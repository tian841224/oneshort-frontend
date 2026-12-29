import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import {
  ApiError,
  isSessionEventPending,
  notifySessionChanged,
  notifySessionExpired,
  onSessionEvent,
} from '../api';
import {
  type ChatAck,
  type ChatMessage,
  createRealtimeClient,
  wsUrlFrom,
  type RealtimeEventOf,
  type RealtimeEventType,
} from './client';

/** 每個分頁只有這一條連線。 */
const realtime = createRealtimeClient({
  url: wsUrlFrom(import.meta.env),
  createSocket: (url) => new WebSocket(url),
  onExpired: notifySessionChanged,
  isOnline: () => navigator.onLine,
  isVisible: () => document.visibilityState === 'visible',
  isIdentityChanging: isSessionEventPending,
});

/**
 * 送出聊天訊息，重送與放棄的方式見 client 的 sendChat。
 * 只有空白的訊息不會儲存，結果沒有 ack。登入已失效時比照寫入請求開啟登入。
 */
export function sendChat(
  message: ChatMessage,
  onResult: (error: ApiError | null, ack?: ChatAck) => void,
) {
  return realtime.sendChat(message, (reply) => {
    if (!('code' in reply)) {
      onResult(null, reply.data);
      return;
    }
    // 即時連線的錯誤沒有 HTTP 狀態碼，轉成同一種錯誤以共用文案。
    onResult(
      new ApiError({
        status: 0,
        code: reply.code,
        detail: reply.message,
        retryAfterSeconds: reply.retry_after ?? null,
      }),
    );
    if (reply.code === 'ACCESS_SESSION_REQUIRED') notifySessionExpired();
  });
}

/** 身分查詢已確認換人，但未收到原本會觸發重連的分頁通知。 */
export const reconnectRealtime = realtime.reconnect;

/** 在根版面掛載一次，維持整個分頁的即時連線。 */
export function useRealtimeConnection() {
  const client = useQueryClient();
  useEffect(() => {
    function resume() {
      if (document.visibilityState === 'visible') realtime.resume();
    }
    window.addEventListener('online', realtime.reconnect);
    document.addEventListener('visibilitychange', resume);
    const cleanups = [
      realtime.onRefresh(() => {
        void client.invalidateQueries({}, { cancelRefetch: false });
      }),
      onSessionEvent((reason) => {
        if (reason !== 'member-required') realtime.reconnect();
      }),
      realtime.start(),
    ];
    return () => {
      window.removeEventListener('online', realtime.reconnect);
      document.removeEventListener('visibilitychange', resume);
      for (const cleanup of cleanups) cleanup();
    };
  }, [client]);
}

export function useRealtimeEvent<T extends RealtimeEventType>(
  type: T,
  handler: (event: RealtimeEventOf<T>) => void,
) {
  const handle = useEffectEvent(handler);
  useEffect(
    () =>
      realtime.on(type, (event) => {
        handle(event);
      }),
    [type],
  );
}

/**
 * 掛載期間訂閱房間，多個元件可以訂閱同一個房間。
 * 畫面的資料可能在訂閱成功前就已讀取，用 onJoined 補讀期間的變動。
 */
export function useRealtimeRoom(room: string, onJoined: () => void) {
  const joined = useEffectEvent(onJoined);
  useEffect(() => {
    const cleanups = [
      realtime.onJoined((name) => {
        if (name === room) joined();
      }),
      realtime.subscribe(room),
    ];
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [room]);
}

/** 連續連線失敗，畫面資料暫時不會自動更新。 */
export function useRealtimePaused() {
  return useSyncExternalStore(realtime.onPausedChange, realtime.isPaused);
}
