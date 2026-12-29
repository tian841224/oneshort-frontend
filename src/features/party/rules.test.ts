import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { roles } from '../identity/fixtures';
import { seated, slot } from './fixtures';
import { explain } from './page-copy';
import {
  fitsSlot,
  isChannel,
  isLevelRange,
  isLevelText,
  isNote,
  isPartyId,
  isPassword,
  isPasswordTooLong,
  isTarget,
  isTitle,
  isUpcoming,
  leavableCharacters,
  lobbyFilters,
  lobbySearch,
} from './rules';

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

describe('席位條件', () => {
  const WARRIOR = 100;
  const PRIEST = 231;
  const BISHOP = 232;
  const ARCHER = 300;
  type Condition = [jobs: number[], min: number | null, max: number | null];

  it.each<[Condition, number, number, boolean]>([
    [[[BISHOP], 140, 160], BISHOP, 150, true],
    [[[BISHOP], 140, 160], BISHOP, 140, true],
    [[[BISHOP], 140, 160], BISHOP, 160, true],
    [[[BISHOP], 140, 160], BISHOP, 139, false],
    [[[BISHOP], 140, 160], BISHOP, 161, false],
    [[[BISHOP], 140, 160], WARRIOR, 150, false],
    [[[BISHOP, WARRIOR], 140, 160], WARRIOR, 150, true],
    [[[BISHOP, WARRIOR], 140, 160], ARCHER, 150, false],
    [[[], 140, 160], WARRIOR, 150, true],
    [[[], 140, 160], ARCHER, 139, false],
    [[[BISHOP], 140, null], BISHOP, 200, true],
    [[[BISHOP], 140, null], BISHOP, 139, false],
    [[[BISHOP], null, 160], BISHOP, 1, true],
    [[[BISHOP], null, 160], BISHOP, 161, false],
    [[[BISHOP], 140, 160], PRIEST, 150, false],
    [[[], null, null], 0, 1, true],
  ])('條件 %j，職業 %i 等級 %i → %s', ([job_class_ids, min_level, max_level], job, level, fits) => {
    expect(fitsSlot({ job_class_id: job, level }, { job_class_ids, min_level, max_level })).toBe(
      fits,
    );
  });
});

describe('房間密碼', () => {
  it.each([
    ['20 個英數字', 'a1'.repeat(10)],
    ['19 個英數字加 1 個 emoji', 'a'.repeat(19) + '\u{1F600}'],
    ['只有空白', ' '],
  ])('%s可以送出', (_, password) => {
    expect(isPassword(password)).toBe(true);
    expect(isPasswordTooLong(password)).toBe(false);
  });

  it('空字串不能送出，但不提示過長', () => {
    expect(isPassword('')).toBe(false);
    expect(isPasswordTooLong('')).toBe(false);
  });

  it('21 個英數字不能送出', () => {
    expect(isPassword('a'.repeat(21))).toBe(false);
    expect(isPasswordTooLong('a'.repeat(21))).toBe(true);
  });
});

describe('建立房間的欄位', () => {
  it.each(['炎', ' 炎魔 ', '魔'.repeat(64), '😀'.repeat(64)])('房間名稱可以填「%s」', (title) => {
    expect(isTitle(title)).toBe(true);
  });
  it.each(['', '  ', '魔'.repeat(65)])('房間名稱不能填「%s」', (title) => {
    expect(isTitle(title)).toBe(false);
  });

  it.each(['1', '0012', '9999'])('頻道可以填 %s', (channel) => {
    expect(isChannel(channel)).toBe(true);
  });
  it.each(['', '12345', 'A1', '-1', '１２'])('頻道不能填「%s」', (channel) => {
    expect(isChannel(channel)).toBe(false);
  });

  it('備註最多 500 字', () => {
    expect(isNote('')).toBe(true);
    expect(isNote('😀'.repeat(500))).toBe(true);
    expect(isNote('字'.repeat(501))).toBe(false);
  });

  it.each([
    [160, 140, false],
    [140, 160, true],
    [140, 140, true],
    [160, null, true],
    [null, 140, true],
    [null, null, true],
  ])('等級下限 %s、上限 %s 能否儲存：%s', (min, max, valid) => {
    expect(isLevelRange(min, max)).toBe(valid);
  });

  it('預約時間必須晚於現在', () => {
    const now = Date.parse('2026-12-25T13:30:00Z');
    expect(isUpcoming('2026-12-25T21:31:00+08:00', now)).toBe(true);
    expect(isUpcoming('2026-12-25T21:30:00+08:00', now)).toBe(false);
    expect(isUpcoming('2026-12-25T21:29:00+08:00', now)).toBe(false);
  });
});

describe('網址中的房間編號', () => {
  it('只接受 UUID', () => {
    expect(isPartyId('01a23ecd-0000-7000-8000-000000000002')).toBe(true);
    for (const id of ['', '1', '../me', '01a23ecd-0000-7000-8000-000000000002/x']) {
      expect(isPartyId(id)).toBe(false);
    }
  });
});

describe('房間頁的申請與席位異動說明', () => {
  const party_id = '01a23ecd-0000-7000-8000-000000000002';

  it.each([
    ['NO_COMPATIBLE_SLOT', '已沒有適合的空位，你的申請已取消。'],
    ['ACCEPTED_ELSEWHERE', '你已加入其他即時隊伍，申請已取消。'],
    ['SETTINGS_CHANGED', '房間設定已變更，你的申請已取消。'],
    ['NEW_REASON', '你的申請已取消。'],
    ['toString', '你的申請已取消。'],
  ])('自動取消的原因是 %s 時顯示對應說明', (reason, expected) => {
    expect(explain({ type: 'party.application_auto_cancelled', party_id, reason }, [])).toBe(
      expected,
    );
  });

  const { hoshino, aoi, amane } = roles;
  it.each<[string[], string]>([
    [[amane.id, hoshino.id], '星野凜、雨音已被移出這支隊伍。'],
    [['unknown', aoi.id, aoi.id], '青嵐已被移出這支隊伍。'],
    [['unknown'], '你已被移出這支隊伍。'],
  ])('收到移出通知 %j 時只列出本人受影響的角色', (character_ids, expected) => {
    const characters = [hoshino, aoi, amane];
    expect(explain({ type: 'party.member_removed', party_id, character_ids }, characters)).toBe(
      expected,
    );
  });
});

describe('可離隊的角色', () => {
  const { hoshino, amane } = roles;
  const characters = [hoshino, amane];
  const leading = slot(1, { member: seated(hoshino, { role: 'LEADER' }) });

  it('隊長星野凜與隊員雨音都在隊時，只有雨音可以離隊', () => {
    const slots = [leading, slot(2, { member: seated(amane) })];
    expect(leavableCharacters(characters, slots)).toEqual([amane]);
  });
  it('只有隊長星野凜在隊時，沒有角色可以離隊', () => {
    expect(leavableCharacters(characters, [leading, slot(2)])).toEqual([]);
  });
  it('星野凜與雨音都是隊員時，兩個都可以離隊', () => {
    const slots = [
      slot(2, { member: seated(amane) }),
      slot(3, { member: seated(hoshino) }),
      slot(4, { member: seated(null, { placeholder_label: '朋友' }) }),
    ];
    expect(leavableCharacters(characters, slots)).toEqual([hoshino, amane]);
  });
});
