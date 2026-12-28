import type { components } from '../../contract/openapi.gen';

export const partyTypes: Record<components['schemas']['PartyType'], string> = {
  BOSS: 'BOSS',
  GROUP: '組隊任務',
  TRAINING: '練功',
};

export const joinCopy = {
  open: '開放',
  password: '需密碼',
  approval: '需審核',
  full: '已滿',
  hidden: '閒置',
};

export const vacancyCopy = {
  anyJob: '職業不限',
  anyLevel: '等級不限',
  anyone: '職業與等級不限',
  unknownJob: '指定職業',
  atLeast: (level: number) => `Lv.${String(level)}+`,
  atMost: (level: number) => `Lv.${String(level)} 以下`,
  range: (level: string) => `Lv.${level}`,
};

/** 建立房間的入口。 */
export const createCopy = {
  create: '建立房間',
  unavailable: '無法開啟建房視窗，請重新整理頁面後再試。',
};

export const roomCopy = {
  now: '即時',
  departNow: '即時出發',
  channel: (channel: string) => `${channel} 頻`,
  count: (members: number, slots: number) => `${String(members)} / ${String(slots)}`,
  full: '已滿員',
  detail: '隊伍詳情',
  collapse: '收起預覽',
  back: '回到大廳',
  members: '隊伍成員',
  leader: '隊長',
  level: (level: number) => `Lv. ${String(level)}`,
  vacancy: '空位',
  enter: '進入房間',
  join: '加入隊伍',
  apply: '加入申請',
  /** 同一間房有多個空位，讓輔助技術分辨是哪一席的按鈕。 */
  atSlot: (action: string, order: number) => `${action}，第 ${String(order)} 席`,
  /** 每一列都有相同的按鈕，讓輔助技術分辨對象。 */
  toward: (action: string, name: string) => action + name,
};

export const entryCopy = {
  passwordTitle: '請輸入房間密碼',
  password: '房間密碼',
  passwordTooLong: '密碼最多 20 字',
  passwordExpired: '驗證已失效，請重新輸入密碼。',
  closed: '這間房已關閉。',
  confirm: '確認',
  sending: '處理中…',
  chooseTitle: '選擇角色',
  chooseJoin: '要讓哪個角色加入隊伍？',
  chooseApply: '要用哪個角色申請？',
  slotTaken: '這個空位剛有變動，請重新選擇。',
  noFit: '沒有符合此條件的角色',
  everyone: '全部角色',
};

/** 閒置確認。 */
export const idleCopy = {
  title: '你還在隊伍裡嗎？',
  hidden: '太久沒有動靜，房間已暫時隱藏。',
  closingIn: (time: string) => `房間將在 ${time} 後關閉。`,
  closing: '房間即將關閉。',
  confirm: '我還在',
  later: '稍後',
  retry: '重試',
  offline: '連線失敗，請重試。',
  offlineInTime: '連線失敗，請在倒數結束前重試。',
};

/** 申請或席位消失的原因。names 是受影響的角色，不知道時為空字串。 */
export const outcomeCopy = {
  rejected: '你的申請未通過。',
  cancelled: '你的申請已取消。',
  /** 依後端的取消原因。 */
  reasons: {
    NO_COMPATIBLE_SLOT: '已沒有適合的空位，你的申請已取消。',
    ACCEPTED_ELSEWHERE: '你已加入其他即時隊伍，申請已取消。',
    SETTINGS_CHANGED: '房間設定已變更，你的申請已取消。',
  } as Partial<Record<string, string>>,
  kicked: (names: string) => `${names || '你'}已被踢出這支隊伍。`,
  removed: (names: string) => `${names || '你'}已被移出這支隊伍。`,
};

export const lobbyCopy = {
  title: '所有房間',
  empty: '目前沒有房間',
  loading: '正在載入房間',
  loadingMore: '正在載入更多房間…',
  moreFailed: '無法載入更多房間。',
  unavailable: '暫時無法連線',
  lobby: '組隊大廳',
  failed: '無法取得最新房間。',
  reload: '重新載入',
  types: '房間類型',
  allTypes: '全部',
  shortGroup: '任務',
  filter: '篩選',
  filterRooms: '篩選房間',
  conditions: '篩選條件',
  recruiting: '招募中',
  clear: '清除',
  noMatch: '沒有符合的房間',
  noMatchDetail: '目前沒有同時符合條件的空位。',
  clearAll: '清除條件',
  adjust: '調整篩選',
  quickJoin: '快速加入',
  quickJoining: '加入中…',
  noQuickMatch: '目前沒有符合條件的開放房',
  passwordRequired: '這間房需要密碼才能進入。',
};

export const filterCopy = {
  target: '挑戰目標',
  job: '職業',
  level: '等級',
  any: '不限',
  onlyNow: '只顯示現在出發的隊伍',
  onlyRecruiting: '只顯示招募中的房間',
  invalidTarget: '挑戰目標格式不正確，最多 64 個字。',
  invalidLevel: '等級請輸入 1 到 200 的整數。',
  loadingJobs: '載入中…',
  cancel: '取消',
  apply: '套用篩選',
};
