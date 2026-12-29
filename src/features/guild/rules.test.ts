import { describe, expect, it } from 'vitest';
import { isDescription, isGuildName, isGuildPassword } from './rules';

describe('公會名稱', () => {
  it('必填，前後空白列入字數，以 Unicode 碼位計算', () => {
    expect(isGuildName('')).toBe(false);
    expect(isGuildName('   ')).toBe(false);
    expect(isGuildName('🌱'.repeat(64))).toBe(true);
    expect(isGuildName(' ' + '樹'.repeat(64))).toBe(false);
  });
});

it('公會介紹選填，去除前後空白後最多 2000 字', () => {
  expect(isDescription('')).toBe(true);
  expect(isDescription('  ' + '🌱'.repeat(2000) + '\n')).toBe(true);
  expect(isDescription('樹'.repeat(2001))).toBe(false);
});

it('只有已設密碼才可留空，最多 20 字，位元組限制交由後端判斷', () => {
  expect(isGuildPassword('', false)).toBe(false);
  expect(isGuildPassword('', true)).toBe(true);
  expect(isGuildPassword('🌱'.repeat(20), false)).toBe(true);
  expect(isGuildPassword('a'.repeat(21), true)).toBe(false);
  expect(isGuildPassword('a'.repeat(21), false)).toBe(false);
});
