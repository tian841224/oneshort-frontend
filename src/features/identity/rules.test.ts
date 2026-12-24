import { describe, expect, it } from 'vitest';
import { guest } from './fixtures';
import {
  hasOtherActive,
  isDiscordUrl,
  isGuestJob,
  isGuestLevel,
  isGuestName,
  isPin,
  loginAccount,
  otherRoles,
  playerCode,
  returnPath,
} from './rules';

describe('快速登入與遊戲綁定', () => {
  it.each([
    ['  a  ', null, null],
    ['12345', '12345', null],
    [' ab1234　', 'AB1234', 'AB1234'],
    ['ab34Cd56', 'AB34CD56', 'AB34CD56'],
    ['a23456789', 'A23456789', null],
    ['AB 1234', null, null],
    ['ａ23456', null, null],
    ['ſ23456', null, null],
    ['ß12345', null, null],
    ['　', null, null],
  ] as const)('先去除前後空白並檢查半形英數，再轉大寫：%j', (value, login, game) => {
    expect(loginAccount(value)).toBe(login);
    expect(playerCode(value)).toBe(game);
  });

  it.each([
    ['A9', null],
    [' abc ', null],
    [' mAp4 ', 'MAP4'],
    ['a234567890123456', 'A234567890123456'],
    ['a2345678901234567', null],
    ['a-01', null],
    ['ab cd', null],
    ['ＡBCD', null],
  ] as const)('登入與註冊帳號均限 4 到 16 碼半形英數字 %j', (raw, expected) => {
    expect(loginAccount(raw)).toBe(expected);
  });

  it.each([
    ['0000', true],
    ['000123', true],
    ['012', false],
    ['0123456', false],
    [' 1234', false],
    ['1a23', false],
    ['０１２３', false],
  ] as const)('PIN 只接受四到六位半形數字：%j', (value, valid) => {
    expect(isPin(value)).toBe(valid);
  });
});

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

describe('會員的其他角色', () => {
  const role = (id: string, is_active: boolean, player_code: string | null = 'AB123456') => ({
    ...guest.character,
    id,
    is_active,
    player_code,
    is_primary: false,
    created_at: '2026-12-20T00:00:00Z',
  });

  it('排除目前角色與已刪除的角色，啟用中的在前，其餘維持原順序', () => {
    const roles = [
      role('停用', false),
      role('目前', true),
      role('啟用', true),
      role('已刪除', false, null),
      role('缺代碼', true, null),
      role('停用二', false),
    ];
    expect(otherRoles(roles, '目前').map(({ id }) => id)).toEqual([
      '啟用',
      '缺代碼',
      '停用',
      '停用二',
    ]);
    expect(otherRoles(roles, undefined).map(({ id }) => id)).toEqual([
      '目前',
      '啟用',
      '缺代碼',
      '停用',
      '停用二',
    ]);
  });

  it('已知限制：停用且沒有代碼但未刪除的角色無法與已刪除的角色區分，暫時一併隱藏', () => {
    const roles = [role('目前', true), role('停用缺代碼', false, null)];
    expect(otherRoles(roles, '目前')).toEqual([]);
  });

  it('只有其他角色仍啟用時，停用這個角色才不會影響私訊', () => {
    const roles = [role('甲', true), role('乙', false)];
    expect(hasOtherActive(roles, '甲')).toBe(false);
    expect(hasOtherActive(roles, '乙')).toBe(true);
  });
});

describe('登入後導向', () => {
  it.each(['/', '/parties/1', '/?room=12&tab=a%2Fb#chat', '/authors'])(
    '保留站內路徑 %s',
    (path) => {
      expect(returnPath(path, 'https://oneshort.test')).toBe(path);
    },
  );

  it.each([
    '//evil.com',
    '\\evil',
    '/\\evil.com',
    '/\t/evil.com',
    '/\n/evil.com',
    '/\t/[',
    '/.//evil.com',
    '/x/..//evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    'parties/1',
    '',
    '/auth/login',
    '/auth/discord/callback?code=1',
    '/x/../auth/login',
    null,
    undefined,
    1,
    ['/parties/1'],
  ])('其他值 %j 一律改回首頁', (value) => {
    expect(returnPath(value, 'https://oneshort.test')).toBe('/');
  });

  it.each([
    ['https://discord.com/oauth2/authorize?state=a', true],
    ['https://discord.com.evil.com/oauth2/authorize', false],
    ['https://discord.com@evil.com/', false],
    ['http://discord.com/oauth2/authorize', false],
    ['javascript:alert(1)', false],
    ['/oauth2/authorize', false],
  ])('只前往 Discord 的授權頁：%s', (url, allowed) => {
    expect(isDiscordUrl(url)).toBe(allowed);
  });
});
