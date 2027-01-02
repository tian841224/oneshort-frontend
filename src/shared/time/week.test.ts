import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, dayParts, formatWeekday, taipeiDay, weekOf } from './week';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(['Asia/Taipei', 'America/New_York', 'Pacific/Kiritimati'])(
  '裝置時區是 %s 時',
  (timeZone) => {
    it('日期依臺灣時間換日', () => {
      vi.stubEnv('TZ', timeZone);
      expect(taipeiDay('2027-01-03T15:59:00Z')).toBe('2027-01-03');
      expect(taipeiDay('2027-01-03T16:00:00Z')).toBe('2027-01-04');
    });

    it('一週從週一到週日，可以跨年', () => {
      vi.stubEnv('TZ', timeZone);
      const week = [
        '2026-12-28',
        '2026-12-29',
        '2026-12-30',
        '2026-12-31',
        '2027-01-01',
        '2027-01-02',
        '2027-01-03',
      ];
      expect(weekOf('2026-12-28')).toEqual(week);
      expect(weekOf('2027-01-01')).toEqual(week);
      expect(weekOf('2027-01-03')).toEqual(week);
      expect(weekOf('2027-01-04')[0]).toBe('2027-01-04');
    });

    it('往後與往前數日，可以跨月與跨過日光節約時間', () => {
      vi.stubEnv('TZ', timeZone);
      expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
      expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
      expect(addDays('2027-03-13', 7)).toBe('2027-03-20');
    });

    it('顯示月、日與星期', () => {
      vi.stubEnv('TZ', timeZone);
      expect(formatWeekday('2026-12-16')).toBe('12/16（三）');
      expect(formatWeekday('2027-01-03')).toBe('1/3（日）');
      expect(dayParts('2027-01-04')).toEqual({ year: 2027, month: 1, date: 4, weekday: '一' });
    });
  },
);
