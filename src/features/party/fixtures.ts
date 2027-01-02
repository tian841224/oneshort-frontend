import { http, HttpResponse } from 'msw';
import { vi } from 'vitest';
import type { components } from '../../contract/openapi.gen';
import { server } from '../../mocks/server';
import { base, problem } from '../identity/fixtures';

type Schemas = components['schemas'];
type Room = Schemas['PartySummaryResponse'];
type Vacancy = Schemas['PartyVacancy'];
type Party = Schemas['PartyDetailResponse'];
type Slot = Schemas['PartySlotResponse'];
type Character = Schemas['PartyMemberCharacterResponse'];
type Application = Schemas['PartyPendingApplicationResponse'];
type Reply = Response | Promise<Response>;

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

export const raidTargets = [
  { id: '01a23ecd-3333-7000-8000-000000000001', kind: 'BOSS', name: '殘暴炎魔', sort_order: 1 },
  { id: '01a23ecd-3333-7000-8000-000000000002', kind: 'BOSS', name: '拉圖斯', sort_order: 2 },
  {
    id: '01a23ecd-3333-7000-8000-000000000003',
    kind: 'GROUP',
    name: '月妙組隊任務',
    sort_order: 3,
  },
] satisfies Schemas['CatalogRaidTargetItem'][];

/** 兩張「第一練武場」同名，地區不同。 */
export const maps = [
  { id: 1001, code: '1001', name: '大菇菇', region: '楓之島' },
  { id: 1002, code: '1002', name: '冒險者修練場１', region: '楓之島' },
  { id: 1003, code: '1003', name: '第一練武場', region: '耶雷弗' },
  { id: 1004, code: '1004', name: '第一練武場', region: '隱藏地圖' },
] satisfies Schemas['CatalogMapItem'][];

const nobody = {
  is_member: false,
  is_manager: false,
  is_visitor: false,
  has_pending_application: false,
};
const leader: Character = {
  id: '01a23ecd-1111-7000-8000-000000000001',
  name: '狐狸拿鐵',
  level: 161,
  job_class_id: 112,
  player_code: 'FOX01',
};

export function slotId(order: number) {
  return `01a23ecd-2222-7000-8000-${String(order).padStart(12, '0')}`;
}

/** 開放中的席位，沒有條件。 */
export function slot(order: number, overrides: Partial<Slot> = {}): Slot {
  return {
    id: slotId(order),
    slot_order: order,
    is_open: true,
    is_required: false,
    job_class_ids: [],
    min_level: null,
    max_level: null,
    note: '',
    member: null,
    ...overrides,
  };
}

export function seated(
  character: Character | null,
  overrides: Partial<NonNullable<Slot['member']>> = {},
): NonNullable<Slot['member']> {
  return {
    member_id: crypto.randomUUID(),
    role: 'MEMBER',
    character,
    placeholder_label: null,
    joined_at: '2026-12-24T12:00:00Z',
    ...overrides,
  };
}

/** 其他玩家的待審申請。slot 是申請時選擇的席位。 */
export function application(character: Character, slot: number | null): Application {
  return {
    id: crypto.randomUUID(),
    character,
    preferred_slot_id: slot === null ? null : slotId(slot),
    created_at: '2026-12-24T12:46:00Z',
  };
}

/** 閒置提醒的個人通知。minutes 是幾分鐘前送出的。 */
export function idleNotice(
  partyId: string,
  stage: Schemas['PartyIdleStage'],
  minutes = 0,
): Schemas['MessagingNotificationItem'] {
  return {
    id: crypto.randomUUID(),
    type: 'party.idle_warning',
    actor: null,
    created_at: new Date(Date.now() - minutes * 60_000).toISOString(),
    read_at: null,
    data: { party_id: partyId, stage },
  };
}

/** 第 1 席是隊長狐狸拿鐵，其餘席位依 slots。 */
export function party(
  number: number,
  overrides: Partial<Party> = {},
  slots: Slot[] = [slot(5), slot(6)],
): Party {
  const { id, title } = room(number, '菇菇練等，歡迎新手');
  return {
    id,
    title,
    type: 'TRAINING',
    kind: 'STANDARD',
    scope: 'PUBLIC',
    status: 'RECRUITING',
    timing: 'IMMEDIATE',
    scheduled_at: null,
    active_until: '2026-12-25T12:00:00Z',
    created_at: '2026-12-24T12:00:00Z',
    updated_at: '2026-12-24T12:00:00Z',
    closed_at: null,
    close_reason: null,
    hidden_reason: null,
    target: { name: '大菇菇', raid_target_id: null, map_id: 1001, custom_name: null },
    note: '',
    channel: null,
    password: null,
    requires_password: false,
    requires_approval: false,
    allow_unlinked: true,
    revision: 1,
    slots: [slot(1, { member: seated(leader, { role: 'LEADER' }) }), ...slots],
    viewer: nobody,
    ...overrides,
  };
}

/**
 * 一間房的詳情、加入與審核端點。預設依送出的內容更新房間，個別測試以 mockImplementationOnce 改成失敗。
 * characters 是本人的角色，入席後顯示在席位上。queue 是隊長看到的待審申請，接受後一律坐到第一個空位。
 * 公會房不能看房，密碼另外驗證。
 */
export function serveParty(
  initial: Party,
  {
    characters = [],
    queue = [],
    password,
  }: {
    characters?: Omit<Character, 'player_code'>[];
    queue?: Application[];
    password?: string;
  } = {},
) {
  const state = {
    party: initial,
    queue,
    applications: [] as Pick<
      Schemas['PartyMyApplicationResponse'],
      'id' | 'party_id' | 'character_id' | 'preferred_slot_id' | 'status'
    >[],
  };
  const done = () => new HttpResponse(null, { status: 204 });
  function update(viewer: Partial<Party['viewer']>, slots = state.party.slots) {
    const revision = state.party.revision + 1;
    state.party = { ...state.party, revision, slots, viewer: { ...nobody, ...viewer } };
    return done();
  }
  function place(order: (item: Slot) => boolean, id: string) {
    const found = characters.find((character) => character.id === id);
    return state.party.slots.map((item) =>
      order(item)
        ? { ...item, member: found ? seated({ player_code: null, ...found }) : null }
        : item,
    );
  }
  let verified = false;
  const known = () => verified || Object.values(state.party.viewer).some(Boolean);
  const read = vi.fn<() => Reply>(() =>
    password !== undefined && !known()
      ? problem(403, 'PARTY_PASSWORD_REQUIRED')
      : HttpResponse.json(state.party),
  );
  const visit = vi.fn<(body: Schemas['PartyVisitRequest'], key: string | null) => Reply>((body) => {
    if (state.party.scope === 'GUILD') return problem(409, 'PARTY_JOIN_METHOD_INVALID');
    if (password !== undefined && body.password === undefined)
      return problem(403, 'PARTY_PASSWORD_REQUIRED');
    if (password !== body.password) return problem(403, 'PARTY_PASSWORD_INCORRECT');
    return update({ is_visitor: true });
  });
  const verify = vi.fn<(body: Schemas['PartyVerifyPasswordRequest'], key: string | null) => Reply>(
    (body) => {
      if (password !== body.password) return problem(403, 'PARTY_PASSWORD_INCORRECT');
      verified = true;
      return done();
    },
  );
  const exit = vi.fn<(key: string | null) => Reply>(() => update({}));
  const join = vi.fn<(body: Schemas['PartyJoinRequest'], key: string | null) => Reply>((body) =>
    update(
      { is_member: true },
      place((item) => item.id === body.slot_id, body.character_id),
    ),
  );
  const close = vi.fn<(key: string | null) => Reply>(() =>
    update({ is_member: true, is_manager: true }),
  );
  const leave = vi.fn<(query: string, key: string | null) => Reply>((query) => {
    const only = new URLSearchParams(query).get('character_id');
    const mine = characters.map(({ id }) => id).filter((id) => !only || id === only);
    const slots = state.party.slots.map((item) =>
      item.member?.role !== 'LEADER' && mine.includes(item.member?.character?.id ?? '')
        ? { ...item, member: null }
        : item,
    );
    const stays = slots.some((item) =>
      characters.some(({ id }) => id === item.member?.character?.id),
    );
    if (stays) return update({ is_member: true }, slots);
    return update(state.party.scope === 'GUILD' ? {} : { is_visitor: true }, slots);
  });
  const apply = vi.fn<(body: Schemas['PartyApplyRequest'], key: string | null) => Reply>((body) => {
    const sent = {
      id: crypto.randomUUID(),
      party_id: state.party.id,
      character_id: body.character_id,
      preferred_slot_id: body.preferred_slot_id ?? null,
      status: 'PENDING' as const,
    };
    state.applications = [...state.applications, sent];
    update({ has_pending_application: true });
    return HttpResponse.json(sent, { status: 201 });
  });
  const withdraw = vi.fn<(applicationId: string, key: string | null) => Reply>((applicationId) => {
    state.applications = state.applications.filter((item) => item.id !== applicationId);
    return update(
      state.applications.length ? { has_pending_application: true } : { is_visitor: true },
    );
  });
  const list = vi.fn<(query: string) => Reply>(() =>
    HttpResponse.json({ items: state.queue, next_cursor: null }),
  );
  const review = vi.fn<
    (
      applicationId: string,
      action: Schemas['PartyReviewRequest']['action'],
      key: string | null,
    ) => Reply
  >((applicationId, action) => {
    const reviewed = state.queue.find((item) => item.id === applicationId);
    if (!reviewed) return problem(404, 'PARTY_APPLICATION_NOT_FOUND');
    state.queue = state.queue.filter((item) => item !== reviewed);
    if (action === 'accept') {
      const seat = state.party.slots.find((item) => item.is_open && !item.member);
      update(
        state.party.viewer,
        state.party.slots.map((item) =>
          item === seat ? { ...item, member: seated(reviewed.character) } : item,
        ),
      );
    }
    return HttpResponse.json({
      ...reviewed,
      party_id: state.party.id,
      character_id: reviewed.character.id,
      status: action === 'accept' ? 'ACCEPTED' : 'REJECTED',
      decided_at: '2026-12-24T13:00:00Z',
    });
  });
  const kick = vi.fn<(memberId: string, key: string | null) => Reply>((memberId) =>
    update(
      state.party.viewer,
      state.party.slots.map((item) =>
        item.member?.member_id === memberId ? { ...item, member: null } : item,
      ),
    ),
  );
  const editSlot = vi.fn<
    (slotId: string, body: Schemas['PartySlotEditRequest'], key: string | null) => Reply
  >((slotId, { character_id, ...changes }) => {
    const slots = character_id
      ? place((item) => item.id === slotId, character_id)
      : state.party.slots.map((item) =>
          item.id === slotId ? { ...item, ...(changes as Partial<Slot>) } : item,
        );
    update(state.party.viewer, slots);
    return HttpResponse.json(slots.find(({ id }) => id === slotId));
  });
  const replace = vi.fn<(body: Schemas['PartyReplacePartyRequest'], key: string | null) => Reply>(
    ({ revision, slots }) => {
      if (revision !== state.party.revision) return problem(409, 'PARTY_REVISION_CONFLICT');
      update(
        state.party.viewer,
        slots.map(({ id, ...changes }, index) => ({
          ...(state.party.slots.find((item) => item.id === id) ??
            slot(index + 1, { id: crypto.randomUUID() })),
          ...(changes as Partial<Slot>),
          slot_order: index + 1,
        })),
      );
      return HttpResponse.json(state.party);
    },
  );
  const edit = vi.fn<(body: Schemas['PartyUpdatePartyRequest'], key: string | null) => Reply>(
    ({ hidden, ...body }) => {
      state.party = { ...state.party, ...(body as Partial<Party>), password: null };
      if (hidden !== undefined) {
        state.party.status = hidden ? 'HIDDEN' : 'RECRUITING';
        state.party.hidden_reason = hidden ? 'MANUAL' : null;
      }
      update(state.party.viewer);
      return HttpResponse.json(state.party);
    },
  );
  /** 有人確認還在，因閒置而隱藏的房間恢復公開。 */
  const confirm = vi.fn<(key: string | null) => Reply>(() => {
    state.party = { ...state.party, status: 'RECRUITING', hidden_reason: null };
    return update(state.party.viewer);
  });
  const url = base + '/parties/' + initial.id;
  const key = (request: Request) => request.headers.get('Idempotency-Key');
  server.use(
    http.get(url, () => read()),
    http.delete(url, ({ request }) => close(key(request))),
    http.patch(url, async ({ request }) => edit((await request.json()) as never, key(request))),
    http.put(url, async ({ request }) => replace((await request.json()) as never, key(request))),
    http.patch(url + '/slots/:slotId', async ({ params, request }) =>
      editSlot(String(params.slotId), (await request.json()) as never, key(request)),
    ),
    http.post(url + '/liveness', ({ request }) => confirm(key(request))),
    http.put(url + '/visitors/me', async ({ request }) =>
      visit((await request.json()) as never, key(request)),
    ),
    http.post(url + '/password-checks', async ({ request }) =>
      verify((await request.json()) as never, key(request)),
    ),
    http.delete(url + '/visitors/me', ({ request }) => exit(key(request))),
    http.post(url + '/members', async ({ request }) =>
      join((await request.json()) as never, key(request)),
    ),
    http.delete(url + '/members/me', ({ request }) =>
      leave(new URL(request.url).search.slice(1), key(request)),
    ),
    http.delete(url + '/members/:memberId', ({ params, request }) =>
      kick(String(params.memberId), key(request)),
    ),
    http.get(url + '/applications', ({ request }) => list(new URL(request.url).search.slice(1))),
    http.patch(url + '/applications/:applicationId', async ({ params, request }) => {
      const { action } = (await request.json()) as Schemas['PartyReviewRequest'];
      return review(String(params.applicationId), action, key(request));
    }),
    http.delete(url + '/applications/:applicationId', ({ params, request }) =>
      withdraw(String(params.applicationId), key(request)),
    ),
    http.post(url + '/applications', async ({ request }) =>
      apply((await request.json()) as never, key(request)),
    ),
    http.get(base + '/me/applications', ({ request }) =>
      HttpResponse.json({
        items: state.applications.filter(
          ({ party_id }) => party_id === new URL(request.url).searchParams.get('party_id'),
        ),
        next_cursor: null,
      }),
    ),
  );
  return {
    state,
    read,
    visit,
    verify,
    exit,
    join,
    leave,
    apply,
    close,
    withdraw,
    list,
    review,
    kick,
    editSlot,
    replace,
    edit,
    confirm,
  };
}
