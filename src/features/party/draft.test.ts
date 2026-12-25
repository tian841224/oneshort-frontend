import { describe, expect, it } from 'vitest';
import { type Basics, createRequest, emptyBasics, emptySeat } from './draft';

const leader = '01a23ecd-1111-7000-8000-000000000001';
const alt = '01a23ecd-1111-7000-8000-000000000002';
const zakum = '01a23ecd-3333-7000-8000-000000000001';

function basics(overrides: Partial<Basics> = {}): Basics {
  return { ...emptyBasics, title: '炎魔兩場', raid: zakum, ...overrides };
}

describe('建立房間的送出內容', () => {
  it('一般隊伍帶目標、頻道、備註與每一席的條件，第一席是房主', () => {
    const seats = [
      emptySeat,
      { ...emptySeat, character_id: alt },
      {
        job_class_ids: [232],
        min_level: 140,
        max_level: null,
        note: '需要祈禱',
        character_id: null,
      },
    ];
    expect(
      createRequest(basics({ title: ' 炎魔兩場 ', channel: '12', note: '打兩場' }), leader, seats),
    ).toEqual({
      kind: 'STANDARD',
      scope: 'PUBLIC',
      type: 'BOSS',
      leader_character_id: leader,
      title: '炎魔兩場',
      target_raid_id: zakum,
      note: '打兩場',
      channel: '12',
      scheduled_at: null,
      requires_password: false,
      requires_approval: false,
      allow_unlinked: true,
      slots: [
        {},
        { job_class_ids: [], min_level: null, max_level: null, note: '', character_id: alt },
        {
          job_class_ids: [232],
          min_level: 140,
          max_level: null,
          note: '需要祈禱',
          character_id: null,
        },
      ],
    });
  });

  it('練功只帶地圖，沒填頻道時送出 null', () => {
    const body = createRequest(basics({ type: 'TRAINING', map: 1001 }), leader, [emptySeat]);
    expect(body).toMatchObject({ type: 'TRAINING', target_map_id: 1001, channel: null });
    expect(body).not.toHaveProperty('target_raid_id');
    expect(body.slots).toEqual([{}]);
  });

  it('預約時間以臺灣時間送出，改回立即出發後不帶時間', () => {
    const time = '2026-12-26T21:30';
    expect(
      createRequest(basics({ timing: 'SCHEDULED', time }), leader, [emptySeat]).scheduled_at,
    ).toBe('2026-12-26T21:30:00+08:00');
    expect(
      createRequest(basics({ timing: 'IMMEDIATE', time }), leader, [emptySeat]).scheduled_at,
    ).toBeNull();
  });

  it.each([
    ['open', false, false],
    ['password', true, false],
    ['approval', false, true],
  ] as const)('加入方式 %s 只開啟對應的限制，不夾帶密碼', (method, password, approval) => {
    const body = createRequest(basics({ method, password: 'maple' }), leader, [emptySeat]);
    expect(body).toMatchObject({ requires_password: password, requires_approval: approval });
    expect(JSON.stringify(body)).not.toContain('maple');
  });

  it('快速隊伍只帶席位數，不帶預約時間、席位條件與分身', () => {
    const body = createRequest(
      basics({ kind: 'QUICK', size: '3', timing: 'SCHEDULED', time: '2026-12-26T21:30' }),
      leader,
      [emptySeat, { ...emptySeat, min_level: 140, character_id: alt }],
    );
    expect(body).toMatchObject({ kind: 'QUICK', scheduled_at: null, slots: [{}, {}, {}] });
  });
});
