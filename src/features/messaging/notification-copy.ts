/** 頂列就會用到的通知文案。其他文案放在 copy.ts，不隨首頁下載。 */
export const bellCopy = {
  title: '通知',
  page: '通知中心',
  unread: (count: number) => `${String(count)} 則未讀`,
  updated: (count: number) => `有 ${String(count)} 則未讀通知`,
  loading: '正在載入通知',
  failed: '無法取得通知。',
  unavailable: '無法載入通知，請重試或重新整理頁面。',
};
