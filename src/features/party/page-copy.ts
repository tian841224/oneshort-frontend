import type { components } from '../../contract/openapi.gen';
import type { OwnCharacter } from '../identity';
import { joinCopy, outcomeCopy } from './copy';
import type { PartyNotification } from './outcome';

// 首頁不會用到的文案，獨立成檔才不會計入首頁首次載入的大小。

/** 申請或席位消失的原因。names 是受影響的角色，不知道時為空字串。 */
const roomOutcomeCopy = {
  rejected: '你的申請未通過。',
  cancelled: '你的申請已取消。',
  /** 依後端的取消原因。 */
  reasons: {
    NO_COMPATIBLE_SLOT: '已沒有適合的空位，你的申請已取消。',
    ACCEPTED_ELSEWHERE: '你已加入其他即時隊伍，申請已取消。',
    SETTINGS_CHANGED: '房間設定已變更，你的申請已取消。',
  } as Partial<Record<string, string>>,
  kicked: (names: string) => `${names || '你'}已被踢出這支隊伍。`,
};

/** 在房間頁說明本人的申請或席位為什麼消失。畫面本身已經看得出結果時為 undefined。 */
export function explain(
  { type, reason = '', character_id, character_ids = [] }: PartyNotification,
  characters: OwnCharacter[],
) {
  const names = characters
    .filter(({ id }) => id === character_id || character_ids.includes(id))
    .map(({ name }) => name)
    .join('、');
  switch (type) {
    case 'party.application_rejected':
      return roomOutcomeCopy.rejected;
    case 'party.application_auto_cancelled':
      return Object.hasOwn(roomOutcomeCopy.reasons, reason)
        ? roomOutcomeCopy.reasons[reason]
        : roomOutcomeCopy.cancelled;
    case 'party.member_kicked':
      return roomOutcomeCopy.kicked(names);
    case 'party.member_removed':
      return outcomeCopy.removed(names);
    default:
      return undefined;
  }
}

export const kindCopy: Record<components['schemas']['PartyKind'], string> = {
  STANDARD: '一般隊伍',
  QUICK: '快速隊伍',
};

export const methodCopy = { open: '開放', password: '密碼', approval: '審核' };

/** 建立與編輯房間的欄位。 */
export const formCopy = {
  kinds: '隊伍類型',
  title: '房間名稱',
  timing: '出發時間',
  immediate: '立即出發',
  scheduled: '預約時間',
  channel: '遊戲頻道',
  note: '招募備註',
  size: '席位數',
  people: (count: number) => `${String(count)} 人`,
  method: '加入方式',
  password: '房間密碼',
  allowUnlinked: '允許未綁定 Discord 的玩家',
  optional: '選填',
  chooseRaid: '選擇目標',
  chooseMap: '選擇地圖',
  searchMap: '搜尋地圖',
  noMap: '找不到符合的地圖',
  loading: '載入中…',
  titleRequired: '請輸入房間名稱。',
  titleTooLong: '房間名稱最多 64 字。',
  targetRequired: '請選擇挑戰目標。',
  timeRequired: '請選擇預約時間。',
  timePassed: '預約時間必須晚於現在。',
  invalidChannel: '頻道請輸入 1 到 4 位數字。',
  noteTooLong: '備註最多 500 字。',
  passwordRequired: '請輸入房間密碼。',
  next: '下一步',
  back: '上一步',
};

/** 在公會頁建立的隊伍。 */
export const guildPartyCopy = {
  create: '建立隊伍',
  title: '建立公會隊伍',
  visibility: (guild: string) => `只有「${guild}」的成員看得到這支隊伍。`,
};

export const seatCopy = {
  title: '設定空位',
  limit: '隊伍人數上限',
  fewer: '減少一席',
  more: '增加一席',
  heading: '席位與條件',
  host: '房主',
  add: '我的角色',
  addLabel: '加入我的角色',
  condition: '設條件',
  remove: '移除',
  occupied: (order: number) => `第 ${String(order)} 席已有角色，請先移除。`,
  order: (order: number) => `第 ${String(order)} 席`,
  invalid: (order: number, reason: string) => `第 ${String(order)} 席：${reason}`,
  conditionTitle: (order: number) => `設定第 ${String(order)} 席條件`,
  batch: '批次設定',
  batchTitle: '批次設定條件',
  applyTo: '套用席位',
  addJob: '新增職業',
  removeJob: (name: string) => `移除${name}`,
  min: '最低等級',
  max: '最高等級',
  note: '空位備註',
  invalidRange: '等級下限不可大於上限。',
  save: '儲存',
  apply: '套用',
  chooseTitle: '加入我的角色',
  choose: (order: number) => `要讓哪個角色加入第 ${String(order)} 席？`,
  confirm: '確認加入',
  removeTitle: '移除分身',
  removeQuestion: '確定要移除這個角色嗎？',
};

export const statusCopy: Record<components['schemas']['PartyStatus'], string> = {
  RECRUITING: '招募中',
  ACTIVE: '暫無空位',
  HIDDEN: joinCopy.hidden,
  CLOSED: '已關閉',
};

export const pageCopy = {
  title: '隊伍房間',
  joined: '已入隊',
  pending: '待審核',
  visiting: '看房中',
  exit: '離開房間',
  leave: '離開隊伍',
  loading: '正在載入房間',
  failed: '無法取得最新內容。',
  reserved: '已保留',
  closedSlot: '未開放',
  mine: '（你的角色）',
  applied: '申請已送出',
  fits: (names: string[]) => `${names.join('、')}符合此空位`,
  leaveOne: '確定要讓這個角色離開隊伍嗎？',
  leaveEveryone: '確定要讓你的角色都離開隊伍嗎？',
  leaveWhich: '要讓哪個角色離開隊伍？',
  close: '關閉房間',
  closeQuestion: '確定要關閉這間房嗎？關閉後無法重新開啟。',
  closeUnconfirmed: '無法確認房間是否已關閉，請稍後再試。',
  hide: '隱藏房間',
  publish: '重新公開',
  ended: '隊伍已關閉',
  endedAt: (time: string) => `${time} 關閉`,
  history: '回到紀錄',
};

/** 隊伍頁。 */
export const myCopy = {
  title: '隊伍',
  tabs: '隊伍分頁',
  rooms: '我的隊伍',
  applications: '我的申請',
  history: '參與紀錄',
  immediate: '即時隊伍',
  scheduled: '預約隊伍',
  closed: '最近關閉',
  joinedAt: (time: string) => `${time} 加入`,
  signIn: '登入或建立訪客後，就能看到你的隊伍。',
  login: '登入',
  noRooms: '你還沒有加入隊伍。',
  noApplications: '目前沒有等待審核的申請。',
  noHistory: '最近 7 天沒有參與紀錄。',
  roomsFailed: '無法取得隊伍。',
  applicationsFailed: '無法取得申請。',
  historyFailed: '無法取得紀錄。',
  loadingMore: '正在載入更多紀錄…',
  moreFailed: '無法載入更多紀錄。',
};

/** 參與紀錄目前的狀態。 */
export const participationCopy: Record<components['schemas']['PartyHistoryStatus'], string> = {
  JOINED: '在隊中',
  CLOSED: '已關閉',
  LEFT: '已離隊',
};

export const closeReasonCopy: Record<components['schemas']['PartyCloseReason'], string> = {
  LEADER_CLOSED: '房主已關閉房間。',
  ADMIN: '管理員已關閉房間。',
  IDLE_TIMEOUT: '太久沒有動靜，房間已自動關閉。',
  LEADER_EXPIRED: '房主已離開，房間已關閉。',
  EMPTY: '房主離開公會後沒有人接任，房間已關閉。',
  GUILD_DISBANDED: '公會已解散，房間已關閉。',
};

/** 房主修改房間設定與空位。 */
export const editCopy = {
  settings: '編輯房間',
  slot: '調整條件',
  vacancies: '調整空位',
  unavailable: '無法開啟視窗，請重新整理頁面後再試。',
  shut: '關閉',
  /** 整列都是按鈕，名稱要說明是哪一席、目前的狀態與按下後的結果。 */
  toggle: (order: number, open: boolean) =>
    `第 ${String(order)} 席${open ? '開放中，按下後關閉招募' : '已關閉，按下後開放招募'}`,
  slotTitle: (order: number) => `調整第 ${String(order)} 席`,
  slotTaken: (order: number) => `第 ${String(order)} 席剛有人加入，條件沒有儲存。`,
  showMembers: '查看名單',
  count: '空位',
  remove: '刪除',
  add: '新增空位',
  joined: (orders: number[]) => `第 ${orders.join('、')} 席剛有人加入，請確認後再儲存。`,
  outdated: '名單剛有變動，請確認後再儲存。',
  keepPassword: '不變更',
  willCancel: (count: number) => `儲存後，${String(count)} 筆待審申請會取消。`,
  unsettled: '沒有收到儲存結果，再按一次「儲存」才能修改。',
  /** 沒收到儲存結果時不知道有沒有送出，unsent 為 false。 */
  stopped: (closed: boolean, unsent: boolean) =>
    `${closed ? '房間已關閉' : '你已不是房主'}${unsent ? '，這次修改沒有送出' : ''}。`,
  /** 視窗隨房間收起，還不知道重讀後是否仍能管理。 */
  interrupted: (unsent: boolean) => `房間資格剛有變動${unsent ? '，這次修改沒有送出' : ''}。`,
  slotGone: (order: number) => `第 ${String(order)} 席已被刪除，條件沒有儲存。`,
  saved: '已儲存。',
};

/** 席位右側的操作與確認視窗。 */
export const memberCopy = {
  kick: '踢出',
  kickTitle: '踢出隊員',
  kickQuestion: (name: string) => `確定要將${name}踢出隊伍嗎？`,
  alreadyGone: (name: string) => `${name}已經不在隊伍中。`,
  kicked: (name: string) => `已將${name}踢出隊伍。`,
  withdrawn: '申請已取消。',
  withdraw: '取消申請',
  withdrawTitle: '取消加入申請',
  withdrawQuestion: '確定要收回這筆申請嗎？',
  withdrawWhich: '要收回哪個角色的申請？',
  back: '返回',
};

export const reviewCopy = {
  entry: (count: number) => `待審申請 ${String(count)}`,
  reload: '重新載入待審申請',
  title: '審核申請',
  empty: '目前沒有待審申請。',
  accept: '接受',
  reject: '婉拒',
  /** 重讀後找不到席位時 seat 為 undefined。 */
  accepted: (name: string, seat: string | undefined) => `${name}已加入${seat ?? '隊伍'}。`,
  rejected: (name: string) => `已婉拒${name}的申請。`,
  elsewhere: (name: string) => `${name}已加入其他即時隊伍，申請已取消。`,
  handled: (name: string) => `${name}的申請已取消或處理過。`,
  noSlot: (name: string) => `目前沒有適合${name}的空位。`,
  unavailable: (name: string) => `${name}已停用或刪除，目前無法加入。`,
  kicked: (name: string) => `${name}已多次被移出這間房，無法再加入。`,
};
