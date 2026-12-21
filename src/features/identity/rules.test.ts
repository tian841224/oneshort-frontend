import { describe, expect, it } from 'vitest';
import { isGuestJob, isGuestLevel, isGuestName } from './rules';

describe('建立訪客的欄位', () => {
  it.each([
    ['', false],
    [' \t　', false],
    ['雨', true],
    [' 雨音 ', true],
    ['🌙'.repeat(20), true],
    ['🌙'.repeat(21), false],
    ['👩‍🚀'.repeat(7), false],
    [' ' + '星'.repeat(20), false],
  ] as const)('暱稱按原始字元計數且不可全空白：%j', (name, valid) => {
    expect(isGuestName(name)).toBe(valid);
  });

  it('職業必須選自主檔，編號 0 是有效選項', () => {
    const jobs = [
      { id: 0, name: '初心者' },
      { id: 232, name: '主教' },
    ];
    expect(isGuestJob(0, jobs)).toBe(true);
    expect(isGuestJob(232, jobs)).toBe(true);
    expect(isGuestJob(Number.NaN, jobs)).toBe(false);
    expect(isGuestJob(1, jobs)).toBe(false);
    expect(isGuestJob(0, [])).toBe(false);
  });

  it.each([
    [Number.NaN, false],
    [0, false],
    [1, true],
    [1.5, false],
    [200, true],
    [201, false],
  ] as const)('等級只接受 1 至 200 的整數：%s', (level, valid) => {
    expect(isGuestLevel(level)).toBe(valid);
  });
});
