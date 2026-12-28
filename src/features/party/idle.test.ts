import { describe, expect, it } from 'vitest';
import { latestWarnings } from './idle';

function notice(
  id: string,
  party: string,
  stage: string,
  time: string,
  type = 'party.idle_warning',
) {
  return {
    id,
    type: type as 'party.idle_warning',
    actor: null,
    created_at: `2026-12-25T${time}:00Z`,
    read_at: null,
    data: { party_id: party, stage: stage as 'WARNED' },
  };
}
const ids = (items: ReturnType<typeof notice>[]) => latestWarnings(items).map(({ id }) => id);

describe('要處理的閒置提醒', () => {
  it('同一間房只取最新的一則', () => {
    expect(
      ids([notice('b', 'p1', 'FINAL_WARNED', '12:57'), notice('a', 'p1', 'WARNED', '12:02')]),
    ).toEqual(['b']);
    expect(
      ids([notice('a', 'p1', 'FINAL_WARNED', '11:30'), notice('b', 'p1', 'WARNED', '12:59')]),
    ).toEqual(['b']);
  });

  it('最後提醒優先，同樣階段時先處理較早送出的', () => {
    expect(
      ids([
        notice('a', 'p1', 'WARNED', '12:58'),
        notice('b', 'p2', 'FINAL_WARNED', '12:59'),
        notice('c', 'p3', 'WARNED', '12:30'),
        notice('d', 'p4', 'FINAL_WARNED', '12:57'),
      ]),
    ).toEqual(['d', 'b', 'c', 'a']);
  });

  it('不處理比最新的通知早兩小時的提醒、其他通知與沒有房間編號的內容', () => {
    expect(
      ids([
        notice('a', 'p1', 'WARNED', '10:59'),
        notice('b', 'p2', 'WARNED', '11:01'),
        notice('c', 'p3', 'WARNED', '12:59', 'party.closed'),
        { ...notice('d', 'p4', 'WARNED', '12:59'), data: null as never },
      ]),
    ).toEqual(['b']);
  });

  it('提供房間、階段與送出時間，未知的階段當成一般提醒', () => {
    expect(
      latestWarnings([
        notice('a', 'p1', 'FINAL_WARNED', '12:57'),
        notice('b', 'p2', 'LATER', '12:58'),
      ]),
    ).toEqual([
      { id: 'a', partyId: 'p1', final: true, at: Date.parse('2026-12-25T12:57:00Z') },
      { id: 'b', partyId: 'p2', final: false, at: Date.parse('2026-12-25T12:58:00Z') },
    ]);
  });
});
