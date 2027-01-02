import { toTaipei } from './schedule';

const DAY_MS = 24 * 60 * 60 * 1000;
const weekdays = ['日', '一', '二', '三', '四', '五', '六'];

// 日期都是臺灣的 YYYY-MM-DD。運算時當成 UTC 的零點，不受瀏覽器時區影響，也能直接比較先後。

export function taipeiDay(iso: string) {
  return toTaipei(iso).slice(0, 10);
}

export function addDays(day: string, count: number) {
  return new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);
}

/** 這一天所在的一週，從週一到週日。 */
export function weekOf(day: string) {
  const monday = addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** 年、月、日與星期，例如 2026、12、16、三。 */
export function dayParts(day: string) {
  const date = new Date(day);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    date: date.getUTCDate(),
    weekday: weekdays[date.getUTCDay()] ?? '',
  };
}

/** 例如 12/16（三）。 */
export function formatWeekday(day: string) {
  const { month, date, weekday } = dayParts(day);
  return `${String(month)}/${String(date)}（${weekday}）`;
}
