export const statsCopy = {
  online: '在線連線',
};

export const membersCopy = {
  title: '線上成員',
  count: (count: number) => count.toLocaleString('zh-TW') + ' 位',
  search: '搜尋名稱或代碼',
  job: '職業',
  allJobs: '所有職業',
  min: '最低等級',
  max: '最高等級',
  invalidLevel: '等級請輸入 1 至 200。',
  reversedLevels: '最低等級不能高於最高等級。',
  role: (level: number, job: string) => `Lv. ${String(level)} ${job}`,
  loading: '正在載入線上成員',
  loadingMore: '正在載入更多成員',
  empty: '目前沒有角色在線上',
  noMatch: '沒有符合的成員',
};
