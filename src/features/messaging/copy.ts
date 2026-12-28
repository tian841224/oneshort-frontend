import type { components } from '../../contract/openapi.gen';

export const chatCopy = {
  rooms: '聊天室',
  lobby: '大廳',
  chat: '聊天',
  lobbyTitle: '大廳聊天',
  lobbyMessages: '大廳聊天訊息',
  partyMessages: '隊伍聊天訊息',
  unread: (count: number) => `${String(count)} 則未讀`,
  mentions: (count: number) => `${String(count)} 則 tag 你的訊息`,
  loading: '正在載入聊天訊息',
  empty: '尚無聊天訊息',
  role: (level: number, job: string) => `Lv. ${String(level)} ${job}`,
  sending: '傳送中',
  unsent: '未送出',
  newer: '新訊息',
  lobbyInput: '傳訊息到大廳',
  partyInput: '傳訊息到隊伍',
  send: '送出',
  tag: (name: string) => 'tag ' + name,
  limited: '傳送太頻繁，請稍後再傳送',
  limitedFor: (seconds: number) => `傳送太頻繁，${String(seconds)} 秒後可再傳送`,
  outsider: '目前角色不在這支隊伍，請切換角色後再傳送。',
  identityChanged: '身分已變更，請確認後重新傳送。',
};

export const notificationCopy = {
  list: '通知清單',
  unread: '未讀',
  readAll: '全部已讀',
  clear: '全部清除',
  empty: '目前沒有通知',
  signIn: '登入或建立訪客後，就能收到通知。',
  login: '登入',
  outdated: '無法取得最新通知。',
  loadingMore: '正在載入更多通知…',
  moreFailed: '無法載入更多通知。',
};

/** 各類通知的說明。沒有角色名稱時 name 為 undefined。 */
export const eventCopy = {
  applied: (name = '有人') => `${name}申請加入隊伍`,
  joined: (name?: string) => (name ? `${name}已加入隊伍` : '有人加入隊伍'),
  left: (name?: string) => (name ? `${name}已離開隊伍` : '有人離開隊伍'),
  kicked: '你已被踢出隊伍',
  removed: '你已被移出隊伍',
  accepted: '你的申請已通過',
  rejected: '你的申請未通過',
  cancelled: '你的申請已取消',
  /** 依後端的取消原因。 */
  cancelReasons: {
    PARTY_CLOSED: '房間已關閉，你的申請已取消',
    NO_COMPATIBLE_SLOT: '已沒有適合的空位，你的申請已取消',
    ACCEPTED_ELSEWHERE: '你已加入其他即時隊伍，申請已取消',
    SETTINGS_CHANGED: '房間設定已變更，你的申請已取消',
  } as Partial<Record<string, string>>,
  closed: '房間已關閉',
  closeReasons: {
    LEADER_CLOSED: '房主已關閉房間',
    ADMIN: '管理員已關閉房間',
    IDLE_TIMEOUT: '太久沒有動靜，房間已自動關閉',
    LEADER_EXPIRED: '房主已離開，房間已關閉',
    EMPTY: '房主離開公會後沒有人接任，房間已關閉',
    GUILD_DISBANDED: '公會已解散，房間已關閉',
  } satisfies Record<components['schemas']['PartyCloseReason'], string>,
  hidden: '太久沒有動靜，房間已暫時隱藏',
  closing: '太久沒有動靜，房間即將關閉',
  guildAccepted: '你的公會申請已通過',
  guildRejected: '你的公會申請未通過',
};
