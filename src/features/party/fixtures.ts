import type { components } from '../../contract/openapi.gen';

type Room = components['schemas']['PartySummaryResponse'];
type Vacancy = components['schemas']['PartyVacancy'];

export const jobs = [
  { id: 112, name: '英雄' },
  { id: 232, name: '主教' },
  { id: 312, name: '箭神' },
];

export function vacancy(slot: number, ids: number[] = [], min: number | null = null): Vacancy {
  return {
    slot_order: slot,
    job_class_ids: ids,
    min_level: min,
    max_level: null,
    is_required: false,
  };
}

/** 只有隊長的房間，其餘席位依 vacancies 開放。 */
export function room(
  number: number,
  title: string,
  overrides: Partial<Room> = {},
  vacancies: Vacancy[] = [vacancy(6)],
): Room {
  return {
    id: `01a23ecd-0000-7000-8000-${String(number).padStart(12, '0')}`,
    title,
    type: 'BOSS',
    kind: 'STANDARD',
    scope: 'PUBLIC',
    status: 'RECRUITING',
    timing: 'IMMEDIATE',
    scheduled_at: null,
    active_until: '2026-12-25T12:00:00Z',
    created_at: '2026-12-24T12:00:00Z',
    target_name: '殘暴炎魔',
    channel: null,
    requires_password: false,
    requires_approval: false,
    allow_unlinked: true,
    member_count: 6 - vacancies.length,
    slot_count: 6,
    leader: {
      id: '01a23ecd-1111-7000-8000-000000000001',
      name: '狐狸拿鐵',
      level: 161,
      job_class_id: 112,
      player_code: 'FOX01',
    },
    preview: {
      members: [
        {
          slot_order: 1,
          name: '狐狸拿鐵',
          level: 161,
          job_class_id: 112,
          is_leader: true,
          player_code: 'FOX01',
        },
      ],
      vacancies,
      vacancy_count: vacancies.length,
    },
    revision: 1,
    ...overrides,
  };
}
