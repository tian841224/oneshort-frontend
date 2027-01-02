import type { GuildRole, JoinMode } from './api';

export const guildChanged = '公會資料已變更，請重新確認。';

export const guildCopy = {
  title: '公會',
  create: '建立公會',
  joined: '已加入',
  explore: '探索公會',
  search: '搜尋公會名稱',
  searchLimit: '公會名稱最多 64 字。',
  mode: '加入方式',
  allModes: '全部方式',
  loading: '正在讀取公會…',
  failed: '無法取得公會。',
  clear: '清除條件',
  noMatch: '沒有符合的公會。',
  empty: '目前沒有可探索的公會。',
  members: (count: number) => String(count) + ' 位',
  home: '公會首頁',
  announcements: '公會公告',
  navigation: '公會功能',
  tabs: {
    intro: '介紹',
    announcements: '公告',
    parties: '隊伍',
    calendar: '行事曆',
    members: '成員',
    settings: '設定',
  },
  parties: '公會隊伍',
  noParties: '目前沒有公會隊伍。',
  calendar: '公會行事曆',
  schedule: '我的 BOSS 預約',
  thisWeek: '本週',
  nextWeek: '下週',
  today: '今天 · ',
  noSchedule: (week: string) => week + '沒有 BOSS 預約。',
  noScheduleOnDay: '這天沒有 BOSS 預約。',
  roster: '公會成員',
  settings: '公會設定',
  description: '公會介紹',
  noDescription: '尚未填寫公會介紹。',
  officers: '主要成員',
  unknownName: '未設定角色',
  gone: '這個公會已解散或不存在。',
};

export const joinCopy = {
  OPEN: '開放',
  APPROVAL: '需審核',
  PASSWORD: '需密碼',
} satisfies Record<JoinMode, string>;

const roleCopy = {
  LEADER: '會長',
  OFFICER: '幹部',
  MEMBER: '成員',
} satisfies Record<GuildRole, string>;

export function joinLabel(mode: JoinMode) {
  return Object.hasOwn(joinCopy, mode) ? joinCopy[mode] : mode;
}

export function roleLabel(role: GuildRole) {
  return Object.hasOwn(roleCopy, role) ? roleCopy[role] : role;
}
