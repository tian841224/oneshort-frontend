import { describe, expect, it } from 'vitest';
import { actor, notice } from './fixtures';
import { notificationContent } from './notification-content';

const party_id = '01a23ecd-0000-7000-8000-000000000002';
const guild_id = '01a23ecd-5555-7000-8000-000000000001';

describe('通知的說明', () => {
  it.each([
    ['party.application_created', {}, '小莓果申請加入隊伍'],
    ['party.member_joined', {}, '小莓果已加入隊伍'],
    ['party.member_left', { reason: 'LEFT' }, '小莓果已離開隊伍'],
    ['party.application_accepted', {}, '你的申請已通過'],
    ['party.application_rejected', {}, '你的申請未通過'],
    ['party.member_kicked', {}, '你已被踢出隊伍'],
    ['party.member_removed', {}, '你已被移出隊伍'],
    [
      'party.application_auto_cancelled',
      { reason: 'NO_COMPATIBLE_SLOT' },
      '已沒有適合的空位，你的申請已取消',
    ],
    [
      'party.application_auto_cancelled',
      { reason: 'ACCEPTED_ELSEWHERE' },
      '你已加入其他即時隊伍，申請已取消',
    ],
    [
      'party.application_auto_cancelled',
      { reason: 'SETTINGS_CHANGED' },
      '房間設定已變更，你的申請已取消',
    ],
    ['party.application_auto_cancelled', { reason: 'PARTY_CLOSED' }, '房間已關閉，你的申請已取消'],
    ['party.application_auto_cancelled', { reason: 'REMOVED_BY_EDIT' }, '你的申請已取消'],
    ['party.application_auto_cancelled', { reason: 'constructor' }, '你的申請已取消'],
    ['party.closed', { close_reason: 'LEADER_CLOSED' }, '房主已關閉房間'],
    ['party.closed', { close_reason: 'IDLE_TIMEOUT' }, '太久沒有動靜，房間已自動關閉'],
    ['party.closed', { close_reason: '新的原因' }, '房間已關閉'],
    ['party.idle_warning', { stage: 'WARNED' }, '太久沒有動靜，房間已暫時隱藏'],
    ['party.idle_warning', { stage: 'FINAL_WARNED' }, '太久沒有動靜，房間即將關閉'],
  ] as const)('%s %o', (type, data, text) => {
    const item = notice(1, type, { party_id, ...data }, { actor: actor('小莓果') });
    expect(notificationContent(item)).toMatchObject({ text, partyId: party_id });
  });

  it.each([
    ['ACCEPTED', '你的公會申請已通過'],
    ['REJECTED', '你的公會申請未通過'],
  ] as const)('公會申請 %s，沒有可以前往的房間', (status, text) => {
    const item = notice(1, 'guild.join_request_reviewed', { guild_id, status });
    expect(notificationContent(item)).toMatchObject({ text, partyId: undefined });
  });

  it.each([
    ['party.application_created', '有人申請加入隊伍'],
    ['party.member_joined', '有人加入隊伍'],
    ['party.member_left', '有人離開隊伍'],
  ] as const)('%s 沒有角色資料時不顯示名稱', (type, text) => {
    expect(notificationContent(notice(1, type, { party_id }))?.text).toBe(text);
  });
});

describe('隊伍與公會的名稱', () => {
  it('通知帶名稱時顯示', () => {
    expect(
      notificationContent(
        notice(1, 'party.application_accepted', { party_id, party_title: '龍王首推，會帶流程' }),
      )?.place,
    ).toBe('龍王首推，會帶流程');
    expect(
      notificationContent(
        notice(1, 'guild.join_request_reviewed', {
          guild_id,
          status: 'ACCEPTED',
          guild_name: '白夜航線',
        }),
      )?.place,
    ).toBe('白夜航線');
  });

  it.each([undefined, null, '', 3])('名稱為 %s 時不顯示', (party_title) => {
    expect(
      notificationContent(
        notice(1, 'party.application_accepted', { party_id, party_title } as never),
      )?.place,
    ).toBeUndefined();
  });
});

describe('內容不完整', () => {
  it.each([null, undefined, '文字', [], { party_id: 3 }])('資料為 %o 時仍顯示說明', (data) => {
    expect(notificationContent(notice(1, 'party.closed', data as never))).toMatchObject({
      text: '房間已關閉',
      partyId: undefined,
    });
  });

  it.each(['chat.mentioned', 'party.status_changed', 'toString'])('不認得的 %s 略過', (type) => {
    expect(notificationContent(notice(1, type as never, { party_id } as never))).toBeUndefined();
  });
});
