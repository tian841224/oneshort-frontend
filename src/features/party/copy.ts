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
  anyone: '職業等級不限',
  unknownJob: '指定職業',
  slots: (label: string) => `第 ${label} 席`,
  atLeast: (level: number) => `Lv.${String(level)} 以上`,
  atMost: (level: number) => `Lv.${String(level)} 以下`,
  range: (level: string) => `Lv.${level}`,
  missing: (count: number, condition: string) => `缺 ${String(count)} 席 · ${condition}`,
  missingOne: (condition: string) => `缺${condition}`,
};

export const roomCopy = {
  now: '即時',
  departNow: '即時出發',
  channel: (channel: string) => `${channel} 頻`,
  count: (members: number, slots: number) => `${String(members)} / ${String(slots)}`,
  full: '已滿員',
  noVacancy: '暫無空位',
  fullSummary: '已滿員，暫無空位',
  detail: '隊伍詳情',
  collapse: '收起預覽',
  back: '回到大廳',
  requirements: '位置要求',
  shortage: (count: number) => `還缺 ${String(count)} 人`,
  members: '隊伍成員',
  leader: '隊長',
  level: (level: number) => `Lv. ${String(level)}`,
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
