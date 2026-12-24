const DAY_MS = 24 * 60 * 60 * 1000;
const timeZone = 'Asia/Taipei';
const date = new Intl.DateTimeFormat('zh-TW', { timeZone, month: 'numeric', day: 'numeric' });
const time = new Intl.DateTimeFormat('zh-TW', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** 預約時間以臺灣時間顯示，今天與明天用文字，其他日期顯示月日。 */
export function formatSchedule(iso: string, now = new Date()) {
  const at = new Date(iso);
  let day = date.format(at);
  if (day === date.format(now)) day = '今天';
  else if (day === date.format(now.getTime() + DAY_MS)) day = '明天';
  return `${day} ${time.format(at)}`;
}
