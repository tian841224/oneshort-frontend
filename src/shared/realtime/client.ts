import type { components } from '../../contract/openapi.gen';

export type RealtimeEvent = components['schemas']['RealtimeEvent'];
export type RealtimeEventType = RealtimeEvent['type'];
export type RealtimeEventOf<T extends RealtimeEventType> = Extract<RealtimeEvent, { type: T }>;

type Operation =
  components['schemas']['RealtimeSubscribeOp'] | components['schemas']['RealtimeUnsubscribeOp'];
type Reply =
  components['schemas']['RealtimeAckFrame'] | components['schemas']['RealtimeErrorFrame'];

const SESSION_REVOKED = 4401;
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;
/** 連線維持這麼久才算穩定，剛連上就被關閉仍算連續失敗。 */
const STABLE_MS = 10_000;
const PAUSE_AFTER_FAILURES = 5;
const MAX_REFRESH_DELAY_MS = 5000;

interface Options {
  url: string;
  createSocket: (url: string) => WebSocket;
  /** session 已失效（關閉碼 4401）；由呼叫端讓身分重讀。 */
  onExpired: () => void;
  isOnline: () => boolean;
  isVisible: () => boolean;
  random?: () => number;
}

/** 同一個房間的所有使用者共用一筆，以物件本身辨識這次登記是否仍有效。 */
interface Subscription {
  room: string;
  users: number;
  /** 曾經訂閱成功。 */
  joined: boolean;
}

export function createRealtimeClient({
  url,
  createSocket,
  onExpired,
  isOnline,
  isVisible,
  random = Math.random,
}: Options) {
  const rooms = new Map<string, Subscription>();
  const pending = new Map<string, Subscription>();
  const handlers = new Map<string, Set<(event: never) => void>>();
  const refreshListeners = new Set<() => void>();
  const joinedListeners = new Set<(room: string) => void>();
  const pausedListeners = new Set<() => void>();

  let running = false;
  let socket: WebSocket | null = null;
  let openedAt: number | null = null;
  let attempted = false;
  let expired = false;
  let failures = 0;
  let paused = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  let lastRef = 0;

  function setPaused(value: boolean) {
    if (paused === value) return;
    paused = value;
    for (const listener of pausedListeners) listener();
  }

  function send(frame: Operation) {
    socket?.send(JSON.stringify(frame));
  }

  function sendSubscribe(subscription: Subscription) {
    const ref = String(++lastRef);
    pending.set(ref, subscription);
    send({ op: 'subscribe', ref, room: subscription.room });
  }

  // 後端對已訂閱的房間重複訂閱不會出錯，因此不分公開或私密房間一律重送。
  function subscribeAll() {
    pending.clear();
    for (const subscription of rooms.values()) sendSubscribe(subscription);
  }

  function scheduleRefresh() {
    refreshTimer ??= setTimeout(() => {
      refreshTimer = undefined;
      for (const listener of refreshListeners) listener();
    }, random() * MAX_REFRESH_DELAY_MS);
  }

  function release() {
    if (openedAt !== null && Date.now() - openedAt >= STABLE_MS) failures = 0;
    clearTimeout(retryTimer);
    retryTimer = undefined;
    const old = socket;
    socket = null;
    openedAt = null;
    pending.clear();
    old?.close();
  }

  function open() {
    release();
    if (!isOnline()) return;
    const missed = attempted;
    attempted = true;
    const current = createSocket(url);
    socket = current;
    current.addEventListener('open', () => {
      if (socket !== current) return;
      openedAt = Date.now();
      expired = false;
      setPaused(false);
      subscribeAll();
      if (missed) scheduleRefresh();
    });
    current.addEventListener('message', ({ data }) => {
      if (socket === current) receive(data);
    });
    current.addEventListener('close', ({ code }) => {
      if (socket === current) closed(code);
    });
  }

  function closed(code: number) {
    release();
    failures++;
    expired = code === SESSION_REVOKED;
    if (isOnline() && failures >= PAUSE_AFTER_FAILURES) setPaused(true);
    const limit = Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** (failures - 1));
    retryTimer = setTimeout(
      () => {
        retryTimer = undefined;
        if (!paused || isVisible()) open();
      },
      limit * (0.5 + random() / 2),
    );
    if (expired) onExpired();
  }

  function receive(data: unknown) {
    const frame = parse(data);
    if (!frame) return;
    if ('op' in frame) {
      settle(frame);
      return;
    }
    if (frame.type === 'subscription.revoked') revoke(frame.data);
    if (frame.type === 'system.resync') {
      subscribeAll();
      scheduleRefresh();
    }
    for (const handler of handlers.get(frame.type) ?? []) handler(frame as never);
  }

  function settle(reply: Reply) {
    const subscription = pending.get(reply.ref ?? '');
    if (!subscription) return;
    pending.delete(reply.ref ?? '');
    if (reply.op === 'ack') {
      join(subscription);
      return;
    }
    if (!('retry_after' in reply) || !reply.retry_after) return;
    const current = socket;
    setTimeout(() => {
      if (socket === current && rooms.get(subscription.room) === subscription) {
        sendSubscribe(subscription);
      }
    }, reply.retry_after * 1000);
  }

  function join(subscription: Subscription) {
    if (subscription.joined || rooms.get(subscription.room) !== subscription) return;
    subscription.joined = true;
    for (const listener of joinedListeners) listener(subscription.room);
  }

  function revoke(data: components['schemas']['RealtimeSubscriptionRevoked']) {
    for (const room of rooms.keys()) {
      if (
        data.room === room ||
        data.rooms?.includes(room) ||
        data.room_prefixes?.some((prefix) => room.startsWith(prefix))
      ) {
        rooms.delete(room);
      }
    }
  }

  function listen<T>(listeners: Set<T>, listener: T) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    /** 開始連線並維持到呼叫回傳的函式為止。 */
    start() {
      running = true;
      open();
      return () => {
        running = false;
        release();
        clearTimeout(refreshTimer);
        refreshTimer = undefined;
        attempted = false;
        expired = false;
        failures = 0;
        setPaused(false);
      };
    },
    /** 身分變更或網路恢復後換一條連線。 */
    reconnect: () => {
      // 4401 已排定重連，屆時就會用新的身分；提早連線會讓連續的 4401 失去退避。
      if (!running || (expired && retryTimer)) return;
      open();
    },
    /** 分頁回到前景時，沒有連線就立即再試。 */
    resume: () => {
      if (running && !socket) open();
    },
    subscribe(room: string) {
      let subscription = rooms.get(room);
      if (subscription) {
        subscription.users++;
      } else {
        subscription = { room, users: 1, joined: false };
        rooms.set(room, subscription);
        if (openedAt !== null) sendSubscribe(subscription);
      }
      const mine = subscription;
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        mine.users--;
        if (mine.users > 0 || rooms.get(room) !== mine) return;
        rooms.delete(room);
        if (openedAt !== null) send({ op: 'unsubscribe', room });
      };
    },
    on<T extends RealtimeEventType>(type: T, handler: (event: RealtimeEventOf<T>) => void) {
      const registered = handlers.get(type) ?? new Set();
      handlers.set(type, registered);
      registered.add(handler);
      return () => {
        registered.delete(handler);
      };
    },
    /** 可能漏收事件時通知重讀目前畫面的資料。 */
    onRefresh: (listener: () => void) => listen(refreshListeners, listener),
    /** 房間第一次訂閱成功時通知，在這之前的變動不會收到事件。重連後改由 onRefresh 通知。 */
    onJoined: (listener: (room: string) => void) => listen(joinedListeners, listener),
    isPaused: () => paused,
    onPausedChange: (listener: () => void) => listen(pausedListeners, listener),
  };
}

function parse(data: unknown): RealtimeEvent | Reply | null {
  try {
    const frame: unknown = typeof data === 'string' ? JSON.parse(data) : null;
    return typeof frame === 'object' ? (frame as RealtimeEvent | Reply | null) : null;
  } catch {
    return null;
  }
}

/** 網址只來自建置時的公開環境變數；沒設定時直接報錯，不從 API 網址推測。 */
export function wsUrlFrom(env: { VITE_WS_URL?: string }): string {
  if (!env.VITE_WS_URL) {
    throw new Error('缺少 VITE_WS_URL：請依 .env.example 設定即時連線網址');
  }
  return env.VITE_WS_URL;
}
