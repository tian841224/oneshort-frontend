import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { isLevelText, isTarget, lobbyFilters, lobbySearch } from './rules';

describe('等級', () => {
  it.each(['1', '156', '200'])('可以填 %s', (text) => {
    expect(isLevelText(text)).toBe(true);
  });
  it.each(['0', '201', '1.5', '-1', '1e2', '１５６', 'abc', ''])('不能填「%s」', (text) => {
    expect(isLevelText(text)).toBe(false);
  });
});

describe('挑戰目標', () => {
  it.each(['殘暴炎魔', ' 殘暴炎魔 ', '魔'.repeat(64), ' ' + '😀'.repeat(64) + ' ', ''])(
    '可以填「%s」',
    (target) => {
      expect(isTarget(target)).toBe(true);
    },
  );
  it.each([
    ['65 字', '魔'.repeat(65)],
    ['含 NUL', '殘暴\0炎魔'],
  ])('%s不能送出', (_, target) => {
    expect(isTarget(target)).toBe(false);
  });
});

describe('網址的篩選條件', () => {
  it('保留有效的條件，目標去掉前後空白', () => {
    expect(
      v.parse(lobbySearch, {
        type: 'BOSS',
        target: ' 殘暴炎魔 ',
        job_class_id: 0,
        level: 156,
        time_scope: 'now',
        status: 'RECRUITING',
      }),
    ).toEqual({
      type: 'BOSS',
      target: '殘暴炎魔',
      job_class_id: 0,
      level: 156,
      time_scope: 'now',
      status: 'RECRUITING',
    });
  });

  // 路由會把驗證結果沒有列出的原始參數併回去，無效的鍵必須明確是 undefined。
  it.each([
    ['type', 'RAID'],
    ['target', '   '],
    ['target', '魔'.repeat(65)],
    ['target', 123],
    ['job_class_id', -1],
    ['job_class_id', '232'],
    ['level', 201],
    ['level', 1.5],
    ['time_scope', 'later'],
    ['status', 'HIDDEN'],
  ])('%s 是 %j 時改為不篩選，並覆寫原始值', (key, value) => {
    const result = v.parse(lobbySearch, { [key]: value });
    expect(Object.entries(result)).toEqual([[key, undefined]]);
  });

  it('送出的條件只有篩選欄位，沒有設定的欄位不出現', () => {
    const search = { type: 'GROUP' as const, level: undefined, mine: true, cursor: 'x' };
    expect(Object.entries(lobbyFilters(search))).toEqual([['type', 'GROUP']]);
    expect(
      lobbyFilters({
        target: '拉圖斯',
        job_class_id: 0,
        level: 1,
        time_scope: 'now',
        status: 'RECRUITING',
      }),
    ).toEqual({
      target: '拉圖斯',
      job_class_id: 0,
      level: 1,
      time_scope: 'now',
      status: 'RECRUITING',
    });
  });
});
