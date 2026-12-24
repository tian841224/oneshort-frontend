import { describe, expect, it } from 'vitest';
import { conditionText, isLimited } from './vacancy';

const jobs = [
  { id: 0, name: '初心者' },
  { id: 112, name: '英雄' },
  { id: 122, name: '聖騎士' },
  { id: 231, name: '祭司' },
  { id: 232, name: '主教' },
  { id: 312, name: '箭神' },
];

function slot(job_class_ids: number[], min_level: number | null, max_level: number | null) {
  return { job_class_ids, min_level, max_level };
}

describe('空位的條件', () => {
  it.each([
    ['職業與等級不限', slot([], null, null)],
    ['主教', slot([232], null, null)],
    ['主教 Lv.140+', slot([232], 140, null)],
    ['祭司或主教 Lv.70–160', slot([231, 232], 70, 160)],
    ['英雄、聖騎士或主教 Lv.130+', slot([112, 122, 232], 130, null)],
    ['初心者 Lv.10', slot([0], 10, 10)],
    ['職業不限 Lv.160 以下', slot([], null, 160)],
    ['職業不限 Lv.120+', slot([], 120, null)],
  ])('%s', (text, condition) => {
    expect(conditionText(condition, jobs)).toBe(text);
  });

  it('還沒取得職業名稱時，不顯示編號', () => {
    expect(conditionText(slot([232], 120, null), undefined)).toBe('指定職業 Lv.120+');
  });

  it('職業、等級上下限任一項有設定就算有限制', () => {
    expect(isLimited(slot([], null, null))).toBe(false);
    expect(isLimited(slot([0], null, null))).toBe(true);
    expect(isLimited(slot([], 1, null))).toBe(true);
    expect(isLimited(slot([], null, 200))).toBe(true);
  });
});
