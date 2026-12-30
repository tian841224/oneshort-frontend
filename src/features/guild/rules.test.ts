import { describe, expect, it } from 'vitest';
import {
  announcementBodyIssue,
  announcementTitleIssue,
  canEditAnnouncement,
  canKick,
  canManageRole,
  canReview,
  isDescription,
  isGuildName,
  isGuildPassword,
  isReviewReason,
  orderedMembers,
} from './rules';
import { ERROR_MESSAGES } from '../../shared/i18n/error-messages';

describe('公會公告', () => {
  it('標題以原文計算 1 到 128 字，不可只有空白或含有零字元', () => {
    expect(announcementTitleIssue('')).toBe('required');
    expect(announcementTitleIssue(' \n　')).toBe('required');
    expect(announcementTitleIssue('雪\0人')).toBe('invalid');
    expect(announcementTitleIssue('雪')).toBeUndefined();
    expect(announcementTitleIssue('🌱'.repeat(128))).toBeUndefined();
    expect(announcementTitleIssue(' ' + '樹'.repeat(128))).toBe('length');
  });

  it('內文原文最多 20000 字，可見文字 1 到 10000 字，不能含有零字元', () => {
    expect(announcementBodyIssue('<p></p>', '')).toBe('required');
    expect(announcementBodyIssue('<p>　</p>', '　')).toBe('required');
    expect(announcementBodyIssue('<p>雪\0</p>', '雪\0')).toBe('invalid');
    expect(announcementBodyIssue('<p>雪</p>', '雪')).toBeUndefined();
    const raw = '<p>' + '&amp;'.repeat(3998) + '星星星</p>';
    const visible = '&'.repeat(3998) + '星星星';
    expect(announcementBodyIssue(raw, visible)).toBeUndefined();
    expect(announcementBodyIssue(raw + '星', visible + '星')).toBe('length');
    const max = '🌱'.repeat(10000);
    expect(announcementBodyIssue('<p>' + max + '</p>', max)).toBeUndefined();
    expect(announcementBodyIssue('<p>' + max + '星</p>', max + '星')).toBe('visible');
  });

  it.each([
    ['LEADER', '別人', true],
    ['LEADER', null, true],
    ['OFFICER', '本人', true],
    ['OFFICER', '別人', false],
    ['OFFICER', null, false],
    ['MEMBER', '本人', false],
    [null, '本人', false],
  ] as const)('職務 %s 對作者 %s 的編輯權限為 %s', (role, author, allowed) => {
    expect(canEditAnnouncement(role, '本人', author)).toBe(allowed);
  });
});

it('名單讀完後不保留已離開的幹部，降職者回到一般成員原本的位置', () => {
  const officer = {
    role: 'OFFICER',
    joined_at: '2026-12-29T12:00:00Z',
    account_id: 'a',
    display_name: '小雨',
    player_code: null,
  } as const;
  const left = { ...officer, account_id: 'b' };
  const first = { ...officer, account_id: 'c', role: 'MEMBER' } as const;
  const demoted = { ...officer, role: 'MEMBER' } as const;
  expect(orderedMembers([left, officer], [first, demoted], false)).toEqual([first, demoted]);
});

it('婉拒理由選填，依原文計算字數且不能含零字元', () => {
  expect(isReviewReason('')).toBe(true);
  expect(isReviewReason('🌱'.repeat(500))).toBe(true);
  expect(isReviewReason('🌱'.repeat(500) + ' ')).toBe(false);
  expect(isReviewReason('\0')).toBe(false);
});

it('各職務只能對權限範圍內的其他成員操作', () => {
  for (const role of [null, 'MEMBER', 'OFFICER', 'LEADER'] as const) {
    expect(canReview(role)).toBe(role === 'OFFICER' || role === 'LEADER');
    for (const target of [null, 'MEMBER', 'OFFICER', 'LEADER'] as const) {
      for (const self of [true, false]) {
        const manage = !self && role === 'LEADER' && (target === 'OFFICER' || target === 'MEMBER');
        expect(canManageRole(role, target, self)).toBe(manage);
        expect(canKick(role, target, self)).toBe(
          manage || (!self && role === 'OFFICER' && target === 'MEMBER'),
        );
      }
    }
  }
});

it('申請與入會錯誤說明可採取的下一步', () => {
  expect(ERROR_MESSAGES.GUILD_PASSWORD_INCORRECT).toBe('公會密碼錯誤，請重新輸入。');
  expect(ERROR_MESSAGES.GUILD_JOIN_REQUEST_NOT_FOUND).toBe('這筆申請已處理或不存在。');
});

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
