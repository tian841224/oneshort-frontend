const DAY_MS = 24 * 60 * 60 * 1000;
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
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

/** 過去的時間以臺灣時間顯示，今天只顯示時刻，其他日期加上月日。 */
export function formatPast(iso: string, now = new Date()) {
  const at = new Date(iso);
  const day = date.format(at);
  return (day === date.format(now) ? '' : day + ' ') + time.format(at);
}

/** 訊息的日期以臺灣時間顯示，今天與昨天用文字，其他日期顯示月日。 */
export function formatDay(iso: string, now = new Date()) {
  const day = date.format(new Date(iso));
  if (day === date.format(now)) return '今天';
  return day === date.format(now.getTime() - DAY_MS) ? '昨天' : day;
}

/** 段落標題的日期，同 formatDay，其他日期寫成「12 月 24 日」。 */
export function formatDayTitle(iso: string, now?: Date) {
  return formatDay(iso, now).replace(/^(\d+)\/(\d+)$/, '$1 月 $2 日');
}

/** 以臺灣時間顯示時刻。 */
export function formatTime(iso: string) {
  return time.format(new Date(iso));
}

/** 剩餘時間顯示為分與秒，例如 04:59。 */
export function formatCountdown(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

/** 轉成日期時間欄位的內容，以臺灣時間表示，不含秒數。 */
export function toTaipei(iso: string) {
  // 臺灣沒有日光節約時間，固定比 UTC 早 8 小時。
  return new Date(Date.parse(iso) + TAIPEI_OFFSET_MS).toISOString().slice(0, 16);
}

/** 日期時間欄位的內容視為臺灣時間，轉成帶時區的 ISO 8601。內容不完整時為 undefined。 */
export function fromTaipei(text: string) {
  const iso = text + ':00+08:00';
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text) && !Number.isNaN(Date.parse(iso))
    ? iso
    : undefined;
}
