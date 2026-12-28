/** 手寫的 WebSocket 替身：由測試決定何時連上、收到訊息或關閉，並記錄送出的操作。 */
export class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static opened: FakeSocket[] = [];

  static get last() {
    const socket = FakeSocket.opened.at(-1);
    if (!socket) throw new Error('尚未建立連線');
    return socket;
  }

  readyState: number = FakeSocket.CONNECTING;
  sent: {
    op: string;
    ref?: string;
    room?: string;
    client_msg_id?: string;
    body?: string;
    sender_character_id?: string;
    mention_character_id?: string;
  }[] = [];
  readonly url: string;

  constructor(url: string | URL) {
    super();
    this.url = String(url);
    FakeSocket.opened.push(this);
  }

  send(data: string) {
    if (this.readyState !== FakeSocket.OPEN) throw new Error('連線尚未開啟，不能送出');
    this.sent.push(JSON.parse(data) as (typeof this.sent)[number]);
  }

  close() {
    this.readyState = FakeSocket.CLOSED;
  }

  accept() {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  drop(code = 1006) {
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(new CloseEvent('close', { code }));
  }

  receive(frame: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(frame) }));
  }

  emit(type: string, data: unknown = {}, room = 'broadcast') {
    this.receive({ id: '1', room, type, data, ts: '2026-12-24T08:00:00Z' });
  }

  /** 送出的聊天訊息。 */
  get chats() {
    return this.sent.filter((frame) => frame.op === 'chat.send');
  }

  /** 依序訂閱過的隊伍房間。每一頁都會訂閱的大廳聊天不列入，它下載完成的時間不固定。 */
  get partyRooms() {
    return this.rooms('subscribe').filter((room) => room !== 'lobby');
  }

  rooms(op: 'subscribe' | 'unsubscribe') {
    return this.sent.filter((frame) => frame.op === op).map((frame) => frame.room);
  }
}
