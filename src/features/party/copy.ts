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
};

export const vacancyCopy = {
  anyJob: '職業不限',
  anyone: '職業與等級不限',
  unknownJob: '指定職業',
  atLeast: (level: number) => `Lv.${String(level)}+`,
  atMost: (level: number) => `Lv.${String(level)} 以下`,
  range: (level: string) => `Lv.${level}`,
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
};

export const entryCopy = {
  passwordTitle: '請輸入房間密碼',
  password: '房間密碼',
  passwordTooLong: '密碼最多 20 字',
  confirm: '確認',
  sending: '處理中…',
  chooseTitle: '選擇角色',
  chooseJoin: '要讓哪個角色加入隊伍？',
  chooseApply: '要用哪個角色申請？',
  slotTaken: '這個空位剛有變動，請重新選擇。',
  noFit: '沒有符合此條件的角色',
  everyone: '全部角色',
};

export const statusCopy: Record<components['schemas']['PartyStatus'], string> = {
  RECRUITING: '招募中',
  ACTIVE: '暫無空位',
  HIDDEN: '隱藏中',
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
  locked: '這間房需要密碼才能進入。',
  expired: '驗證已失效，請重新輸入密碼。',
  typePassword: '輸入密碼',
  reserved: '已保留',
  closedSlot: '未開放',
  mine: '（你的角色）',
  applied: '申請已送出',
  fits: (names: string[]) => `${names.join('、')}符合此空位`,
  leaveOne: '確定要讓這個角色離開隊伍嗎？',
  leaveEveryone: '確定要讓你的角色都離開隊伍嗎？',
  leaveWhich: '要讓哪個角色離開隊伍？',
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
  retryIn: (seconds: number) => `${String(seconds)} 秒後可重試`,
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
