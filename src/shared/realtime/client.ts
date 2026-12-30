import type { components } from '../../contract/openapi.gen';

export type RealtimeEvent = components['schemas']['RealtimeEvent'];
export type RealtimeEventType = RealtimeEvent['type'];
export type RealtimeEventOf<T extends RealtimeEventType> = Extract<RealtimeEvent, { type: T }>;

type Operation = components['schemas']['RealtimeClientOp'];
type Reply =
  components['schemas']['RealtimeAckFrame'] | components['schemas']['RealtimeErrorFrame'];
export type ChatMessage = components['schemas']['MessagingSendChatRequest'];
export type ChatReply =
  components['schemas']['RealtimeChatSendAck'] | components['schemas']['RealtimeErrorFrame'];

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
  /** 身分已變更，但連線還沒換新。這時不送出訊息，避免以另一個身分發言。 */
  isIdentityChanging: () => boolean;
  random?: () => number;
}

/** 同一個房間的所有使用者共用一筆，以物件本身辨識這次登記是否仍有效。 */
interface Subscription {
  room: string;
  users: number;
  /** 曾經訂閱成功。 */
  joined: boolean;
}

/** 還沒有結果的訊息，以物件本身辨識。 */
interface Outgoing {
  message: ChatMessage;
  onReply: (reply: ChatReply) => void;
  /** 已經送出過，後端可能收下了但結果沒有送到。 */
  sent: boolean;
  ref?: string;
  paused?: boolean;
  /** 暫停期間仍須遵守後端指定的重送期限。 */
  retryAt?: number;
  /** 等待重送的計時器。 */
  timer?: number;
}

type Revoked = components['schemas']['RealtimeSubscriptionRevoked'];

/** 撤銷的範圍是否包含這個房間。 */
export function isRevoked({ room, rooms, room_prefixes }: Revoked, name: string) {
  return (
    room === name ||
    (rooms?.includes(name) ?? false) ||
    (room_prefixes?.some((prefix) => name.startsWith(prefix)) ?? false)
  );
}

export function createRealtimeClient({
  url,
  createSocket,
  onExpired,
  isOnline,
  isVisible,
  isIdentityChanging,
  random = () => Math.random(),
}: Options) {
  const rooms = new Map<string, Subscription>();
  const outbox = new Set<Outgoing>();
  const pending = new Map<string, (reply: Reply) => void>();
  const handlers = new Map<string, Set<(event: never) => void>>();
  const refreshListeners = new Set<() => void>();
  const resetListeners = new Set<() => void>();
  const joinedListeners = new Set<(room: string) => void>();
  type Rejected = (room: string, code: components['schemas']['ErrorCode']) => void;
  const rejectedListeners = new Set<Rejected>();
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

  function request(frame: Operation, onReply: (reply: Reply) => void) {
    const ref = String(++lastRef);
    pending.set(ref, onReply);
    send({ ...frame, ref });
    return ref;
  }

  function sendSubscribe(subscription: Subscription) {
    request({ op: 'subscribe', room: subscription.room }, (reply) => {
      subscribed(subscription, reply);
    });
  }

  function sendMessage(outgoing: Outgoing) {
    if (outgoing.paused) return;
    window.clearTimeout(outgoing.timer);
    if (isIdentityChanging()) return;
    const resent = outgoing.sent;
    outgoing.sent = true;
    outgoing.ref = request({ op: 'chat.send', ...outgoing.message }, (reply) => {
      if (!outbox.has(outgoing)) return;
      // 後端先扣發言額度才辨識重送，因此重送會被自己上一次的額度擋下，不代表使用者傳送太頻繁。
      if (
        'code' in reply &&
        reply.retry_after &&
        (resent || reply.code !== 'REQUEST_RATE_LIMITED')
      ) {
        outgoing.retryAt = Date.now() + reply.retry_after * 1000;
        outgoing.timer = window.setTimeout(() => {
          if (openedAt !== null) sendMessage(outgoing);
        }, reply.retry_after * 1000);
        return;
      }
      outbox.delete(outgoing);
      outgoing.onReply(reply as ChatReply);
    });
  }

  // 後端對已訂閱的房間重複訂閱不會出錯，因此不分公開或私密房間一律重送。
  function subscribeAll(reset: boolean) {
    if (reset) for (const listener of resetListeners) listener();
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
      subscribeAll(missed);
      // 後端以 client_msg_id 辨識重送，已收下的訊息不會重複。
      for (const outgoing of outbox) sendMessage(outgoing);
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
      const ref = frame.ref ?? '';
      const onReply = pending.get(ref);
      pending.delete(ref);
      onReply?.(frame);
      return;
    }
    if (frame.type === 'subscription.revoked') revoke(frame.data);
    if (frame.type === 'system.resync') {
      subscribeAll(true);
      scheduleRefresh();
    }
    for (const handler of handlers.get(frame.type) ?? []) handler(frame as never);
  }

  function subscribed(subscription: Subscription, reply: Reply) {
    if (reply.op === 'ack') {
      join(subscription);
      return;
    }
    if (!('code' in reply) || rooms.get(subscription.room) !== subscription) return;
    if (!reply.retry_after) {
      for (const listener of rejectedListeners) listener(subscription.room, reply.code);
      return;
    }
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

  function revoke(data: Revoked) {
    for (const room of rooms.keys()) {
      if (isRevoked(data, room)) rooms.delete(room);
    }
    for (const outgoing of outbox) {
      if (isRevoked(data, outgoing.message.room)) discard(outgoing);
    }
  }

  function pauseMessage(outgoing: Outgoing, keepReply = false) {
    outgoing.paused = true;
    window.clearTimeout(outgoing.timer);
    if (!keepReply && outgoing.ref) pending.delete(outgoing.ref);
  }

  function discard(outgoing: Outgoing) {
    pauseMessage(outgoing);
    outbox.delete(outgoing);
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
    /**
     * 送出聊天訊息。沒有收到結果就斷線，或後端要求稍後再試時，以同一個 client_msg_id 重送。
     * 只有第一次送出就被限流時才通知呼叫端，由呼叫端決定何時再送。
     * 呼叫回傳的函式會放棄等待。暫時核對資格用 pause 與 resume，沿用已傳送狀態和重送期限。
     */
    sendChat: (message: ChatMessage, onReply: (reply: ChatReply) => void) => {
      const outgoing: Outgoing = { message, onReply, sent: false };
      outbox.add(outgoing);
      if (openedAt !== null) sendMessage(outgoing);
      function resume() {
        if (!outgoing.paused || !outbox.has(outgoing)) return;
        const remaining = (outgoing.retryAt ?? 0) - Date.now();
        if (remaining > 0) {
          // 等待期限內繼續暫停，避免這時連上就提早重送。
          window.clearTimeout(outgoing.timer);
          outgoing.timer = window.setTimeout(resume, remaining);
          return;
        }
        outgoing.paused = false;
        // 同一條連線只在背景核對會籍時仍會收到原回覆，不必再發一次。
        if (outgoing.ref && pending.has(outgoing.ref)) return;
        if (openedAt !== null) sendMessage(outgoing);
      }
      function stop() {
        discard(outgoing);
      }
      function pause(keepReply = false) {
        pauseMessage(outgoing, keepReply);
      }
      return Object.assign(stop, { pause, resume });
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
    isRefreshPending: () => refreshTimer !== undefined,
    /** 重連或重新同步時，在重新訂閱與重送前通知需要重新確認資格的使用者。 */
    onReset: (listener: () => void) => listen(resetListeners, listener),
    /** 房間第一次訂閱成功時通知，在這之前的變動不會收到事件。重連後改由 onRefresh 通知。 */
    onJoined: (listener: (room: string) => void) => listen(joinedListeners, listener),
    onRejected: (listener: Rejected) => listen(rejectedListeners, listener),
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
