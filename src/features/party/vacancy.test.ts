import { describe, expect, it } from 'vitest';
import { groupVacancies, jobText, levelText, slotText, vacancySummary } from './vacancy';

const jobs = [
  { id: 0, name: '初心者' },
  { id: 112, name: '英雄' },
  { id: 122, name: '聖騎士' },
  { id: 231, name: '祭司' },
  { id: 232, name: '主教' },
  { id: 312, name: '箭神' },
];

function vacancy(
  slot: number,
  ids: number[],
  min: number | null = null,
  max: number | null = null,
) {
  return {
    slot_order: slot,
    job_class_ids: ids,
    min_level: min,
    max_level: max,
    is_required: false,
  };
}

function summary(...vacancies: ReturnType<typeof vacancy>[]) {
  return vacancySummary(groupVacancies(vacancies), jobs);
}

describe('房間卡的缺額', () => {
  it.each([
    ['缺主教 Lv.120 以上', [vacancy(6, [232], 120)]],
    ['缺祭司或主教 Lv.70–160', [vacancy(6, [231, 232], 70, 160)]],
    ['缺主教', [vacancy(6, [232])]],
    ['缺初心者 Lv.10', [vacancy(6, [0], 10, 10)]],
    ['缺 1 席 · 職業等級不限', [vacancy(6, [])]],
    ['缺 1 席 · Lv.160 以下', [vacancy(6, [], null, 160)]],
    ['缺 3 席 · 職業等級不限', [vacancy(4, []), vacancy(5, []), vacancy(6, [])]],
    ['缺 2 席 · 主教 Lv.120 以上', [vacancy(3, [232], 120), vacancy(6, [232], 120)]],
    ['主教 140+、英雄或箭神 130+', [vacancy(5, [232], 140), vacancy(6, [112, 312], 130)]],
    [
      '主教 70–160、職業不限 160 以下、英雄 ×2',
      [vacancy(3, [232], 70, 160), vacancy(4, [], null, 160), vacancy(5, [112]), vacancy(6, [112])],
    ],
  ])('%s', (text, vacancies) => {
    expect(summary(...vacancies)).toBe(text);
  });

  it('職業順序不同仍是同一種條件', () => {
    expect(summary(vacancy(5, [112, 312], 130), vacancy(6, [312, 112], 130))).toBe(
      '缺 2 席 · 英雄或箭神 Lv.130 以上',
    );
  });

  it('還沒取得職業名稱時，不顯示編號', () => {
    expect(vacancySummary(groupVacancies([vacancy(6, [232], 120)]), undefined)).toBe(
      '缺指定職業 Lv.120 以上',
    );
  });
});

describe('預覽的空位條件', () => {
  it('相同條件的空位合併，依席位順序排列', () => {
    const groups = groupVacancies([vacancy(2, []), vacancy(4, [232], 140), vacancy(5, [])]);
    expect(groups.map(({ slots }) => slots)).toEqual([[2, 5], [4]]);
  });

  it.each([
    [[6], '第 6 席'],
    [[4, 5, 6], '第 4–6 席'],
    [[2, 5], '第 2、5 席'],
  ])('席位 %j 顯示為 %s', (slots, text) => {
    expect(slotText(slots)).toBe(text);
  });

  it.each([
    [[], '職業不限'],
    [[232], '主教'],
    [[112, 312], '英雄或箭神'],
    [[112, 122, 232], '英雄、聖騎士或主教'],
  ])('職業 %j 顯示為 %s', (ids, text) => {
    expect(jobText(ids, jobs)).toBe(text);
  });

  it.each([
    [null, null, '等級不限'],
    [140, null, 'Lv.140 以上'],
    [null, 160, 'Lv.160 以下'],
    [70, 160, 'Lv.70–160'],
    [160, 160, 'Lv.160'],
  ])('等級 %j 到 %j 顯示為 %s', (min, max, text) => {
    expect(levelText(min, max)).toBe(text);
  });
});
