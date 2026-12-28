import { afterEach, expect, it, vi } from 'vitest';
import {
  formatCountdown,
  formatDay,
  formatDayTitle,
  formatPast,
  formatSchedule,
  formatTime,
  fromTaipei,
  toTaipei,
} from './schedule';

// 臺灣時間 2026-12-24 23:30。
const now = new Date('2026-12-24T15:30:00Z');

it.each([
  ['2026-12-24T15:45:00Z', '今天 23:45'],
  ['2026-12-23T16:05:00Z', '今天 00:05'],
  ['2026-12-24T16:00:00Z', '明天 00:00'],
  ['2026-12-25T16:00:00Z', '12/26 00:00'],
  ['2027-01-02T13:30:00Z', '1/2 21:30'],
])('%s 以臺灣時間顯示為 %s', (iso, text) => {
  expect(formatSchedule(iso, now)).toBe(text);
});

it.each([
  ['2026-12-24T12:46:00Z', '20:46'],
  ['2026-12-23T16:05:00Z', '00:05'],
  ['2026-12-23T15:59:00Z', '12/23 23:59'],
])('過去的時間 %s 顯示為 %s', (iso, text) => {
  expect(formatPast(iso, now)).toBe(text);
});

it.each([
  ['2026-12-24T12:46:00Z', '今天', '20:46'],
  ['2026-12-23T16:00:00Z', '今天', '00:00'],
  ['2026-12-23T15:59:00Z', '昨天', '23:59'],
  ['2026-12-22T15:59:00Z', '12/22', '23:59'],
])('訊息時間 %s 的日期為 %s，時刻為 %s', (iso, day, time) => {
  expect(formatDay(iso, now)).toBe(day);
  expect(formatTime(iso)).toBe(time);
});

it.each([
  ['2026-12-24T12:18:00Z', '今天'],
  ['2026-12-23T15:59:00Z', '昨天'],
  ['2026-12-22T15:59:00Z', '12 月 22 日'],
  ['2027-01-02T13:30:00Z', '1 月 2 日'],
])('段落標題的日期 %s 顯示為 %s', (iso, title) => {
  expect(formatDayTitle(iso, now)).toBe(title);
});

it.each([
  [300, '05:00'],
  [299, '04:59'],
  [60, '01:00'],
  [9, '00:09'],
  [0, '00:00'],
])('剩餘 %d 秒顯示為 %s', (seconds, text) => {
  expect(formatCountdown(seconds)).toBe(text);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each(['Asia/Taipei', 'America/New_York', 'UTC'])(
  '裝置時區是 %s 時，輸入的時間仍視為臺灣時間',
  (timeZone) => {
    vi.stubEnv('TZ', timeZone);
    const iso = fromTaipei('2026-12-26T00:30');
    expect(iso).toBe('2026-12-26T00:30:00+08:00');
    expect(new Date(iso ?? '').toISOString()).toBe('2026-12-25T16:30:00.000Z');
  },
);

it.each(['', '2026-12-26', '2026-13-01T10:00', '12026-12-26T10:00'])(
  '「%s」不是有效的日期時間',
  (text) => {
    expect(fromTaipei(text)).toBeUndefined();
  },
);

it.each(['Asia/Taipei', 'America/New_York', 'UTC'])(
  '裝置時區是 %s 時，時間欄位仍帶入臺灣時間',
  (timeZone) => {
    vi.stubEnv('TZ', timeZone);
    expect(toTaipei('2026-12-25T16:05:30Z')).toBe('2026-12-26T00:05');
    expect(toTaipei('2026-12-31T23:59:00-05:00')).toBe('2027-01-01T12:59');
  },
);
