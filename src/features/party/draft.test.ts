import { describe, expect, it } from 'vitest';
import { roles } from '../identity/fixtures';
import {
  type Basics,
  basicsOf,
  createRequest,
  editedSeats,
  emptyBasics,
  emptySeat,
  noEdits,
  rebaseEdits,
  replaceRequest,
  updateRequest,
} from './draft';
import { party, seated, slot, slotId } from './fixtures';

const leader = '01a23ecd-1111-7000-8000-000000000001';
const alt = '01a23ecd-1111-7000-8000-000000000002';
const zakum = '01a23ecd-3333-7000-8000-000000000001';
const other = '01a23ecd-3333-7000-8000-000000000002';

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

  it('公會隊伍固定為一般隊伍，帶公會編號', () => {
    const guild = '01a23ecd-4444-7000-8000-000000000001';
    const body = createRequest(basics({ kind: 'QUICK' }), leader, [emptySeat, emptySeat], guild);
    expect(body).toMatchObject({ kind: 'STANDARD', scope: 'GUILD', guild_id: guild });
    expect(body.slots).toHaveLength(2);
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

describe('編輯房間的送出內容', () => {
  const scheduled = party(2, {
    type: 'BOSS',
    title: '炎魔兩場',
    target: { name: '殘暴炎魔', raid_target_id: zakum, map_id: null, custom_name: null },
    timing: 'SCHEDULED',
    scheduled_at: '2026-12-26T13:30:45Z',
    channel: '12',
    note: '打兩場',
    requires_password: true,
  });
  const saved = basicsOf(scheduled);

  it('帶入目前的設定，不含原本的密碼', () => {
    expect(saved).toEqual({
      kind: 'STANDARD',
      title: '炎魔兩場',
      type: 'BOSS',
      raid: zakum,
      map: null,
      timing: 'SCHEDULED',
      time: '2026-12-26T21:30',
      channel: '12',
      note: '打兩場',
      method: 'password',
      password: '',
      allowUnlinked: true,
      size: '6',
    });
  });

  it.each<[string, Partial<Basics>, object]>([
    ['沒有修改', {}, {}],
    ['只多了前後空白', { title: ' 炎魔兩場 ', channel: ' 12 ' }, {}],
    ['只填新密碼', { password: 'mushroom' }, {}],
    ['清空頻道', { channel: '' }, { channel: null }],
    ['清空備註', { note: '' }, { note: '' }],
    ['改成立即出發', { timing: 'IMMEDIATE' }, { scheduled_at: null }],
    ['改預約時間', { time: '2026-12-26T22:00' }, { scheduled_at: '2026-12-26T22:00:00+08:00' }],
    ['改成審核', { method: 'approval' }, { requires_password: false, requires_approval: true }],
    ['改成開放', { method: 'open' }, { requires_password: false, requires_approval: false }],
    ['只開放已綁定的會員', { allowUnlinked: false }, { allow_unlinked: false }],
    [
      '改成練功地圖',
      { type: 'TRAINING', raid: '', map: 1001 },
      { type: 'TRAINING', target_map_id: 1001, target_raid_id: null, target_custom_name: null },
    ],
    [
      '同類型換目標',
      { raid: other },
      { type: 'BOSS', target_map_id: null, target_raid_id: other, target_custom_name: null },
    ],
  ])('%s', (_, change, expected) => {
    expect(updateRequest(saved, { ...saved, ...change })).toEqual(expected);
  });
});

describe('調整空位', () => {
  const taken = { member: seated(roles.hoshino) };
  const strict = { job_class_ids: [112], min_level: 150, max_level: null, note: '' };
  const slots = [slot(1, taken), slot(2), slot(3, { is_open: false }), slot(4)];
  const edits = {
    removed: [slotId(2)],
    added: ['a', 'b', 'c'],
    conditions: { [slotId(3)]: strict, a: strict },
  };

  it('刪除後依序重新編號，新增的空位接在最後並開放招募', () => {
    expect(
      editedSeats(slots, edits).map(({ id, order, is_open, occupied, min_level }) => [
        id,
        order,
        is_open,
        occupied,
        min_level,
      ]),
    ).toEqual([
      [slotId(1), 1, true, true, null],
      [slotId(3), 2, false, false, 150],
      [slotId(4), 3, true, false, null],
      ['a', 4, true, false, 150],
      ['b', 5, true, false, null],
      ['c', 6, true, false, null],
    ]);
  });

  it('要刪除的席位有人加入後保留該席，新增的空位不超過六席', () => {
    const joined = slots.map((item) => (item.slot_order === 2 ? { ...item, ...taken } : item));
    expect(rebaseEdits(edits, joined)).toEqual({
      ...edits,
      removed: [],
      added: ['a', 'b'],
    });
  });

  it('修改過條件的席位有人加入或已被刪除時，捨棄該席的條件', () => {
    const joined = slots.map((item) => (item.slot_order === 3 ? { ...item, ...taken } : item));
    expect(rebaseEdits(edits, joined).conditions).toEqual({ a: strict });
    expect(rebaseEdits(edits, slots.slice(0, 2)).conditions).toEqual({ a: strict });
  });

  it('快速隊伍只送出備註', () => {
    const quick = { ...party(2, { kind: 'QUICK' }), slots: [slot(1, taken), slot(2)] };
    const changed = { ...noEdits, conditions: { [slotId(2)]: { ...strict, note: '新手可' } } };
    expect(replaceRequest(quick, changed).slots).toEqual([
      { id: slotId(1) },
      { id: slotId(2), note: '新手可' },
    ]);
  });
});
