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
  anyLevel: '等級不限',
  anyone: '職業與等級不限',
  unknownJob: '指定職業',
  atLeast: (level: number) => `Lv.${String(level)}+`,
  atMost: (level: number) => `Lv.${String(level)} 以下`,
  range: (level: string) => `Lv.${level}`,
};

export const createCopy = {
  create: '建立房間',
  unavailable: '無法開啟建房視窗，請重新整理頁面後再試。',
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

export const kindCopy: Record<components['schemas']['PartyKind'], string> = {
  STANDARD: '一般隊伍',
  QUICK: '快速隊伍',
};

export const methodCopy = { open: '開放', password: '密碼', approval: '審核' };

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
  passwordExpired: '驗證已失效，請重新輸入密碼。',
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
