import { describe, expect, it } from 'vitest';
import { onlineFilters } from './rules';

const none = { q: '', job: '', min: '', max: '' };

describe('線上成員的搜尋條件', () => {
  it('沒有填寫時不限制', () => {
    expect(onlineFilters(none)).toEqual({});
    expect(onlineFilters({ ...none, q: '  ', min: ' ' })).toEqual({});
  });

  it('組合名稱或代碼、職業與等級', () => {
    expect(onlineFilters({ q: ' 莓 ', job: '232', min: '140', max: '160' })).toEqual({
      q: '莓',
      job_class_id: 232,
      min_level: 140,
      max_level: 160,
    });
  });

  it('可以只填一邊的等級，也可以選編號為 0 的初心者', () => {
    expect(onlineFilters({ ...none, min: '140' })).toEqual({ min_level: 140 });
    expect(onlineFilters({ ...none, max: '160' })).toEqual({ max_level: 160 });
    expect(onlineFilters({ ...none, job: '0' })).toEqual({ job_class_id: 0 });
  });

  it.each([
    ['1', '200', { min_level: 1, max_level: 200 }],
    ['150', '150', { min_level: 150, max_level: 150 }],
    ['0', '', 'invalidLevel'],
    ['', '201', 'invalidLevel'],
    ['一百', '', 'invalidLevel'],
    ['160', '140', 'reversedLevels'],
  ])('最低「%s」、最高「%s」', (min, max, expected) => {
    expect(onlineFilters({ ...none, min, max })).toEqual(expected);
  });
});
