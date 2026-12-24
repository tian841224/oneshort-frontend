import { expect, it } from 'vitest';
import { formatSchedule } from './schedule';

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
