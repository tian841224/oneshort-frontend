import type { components } from '../../contract/openapi.gen';
import { fromTaipei, toTaipei } from '../../shared/time/schedule';
import { MAX_SLOTS, type Party, type Slot } from './room';

type Schemas = components['schemas'];
type CreateRequest = Schemas['PartyCreatePartyRequest'];
type UpdateRequest = Schemas['PartyUpdatePartyRequest'];
type ReplaceRequest = Schemas['PartyReplacePartyRequest'];

/** 建房第一步與編輯房間的欄位。文字欄位保存輸入框的內容，送出前才轉換。 */
export interface Basics {
  kind: Schemas['PartyKind'];
  title: string;
  type: Schemas['PartyType'];
  /** BOSS 與組隊任務的目標。還沒選擇時為空字串。 */
  raid: string;
  /** 練功的地圖。 */
  map: number | null;
  timing: Schemas['PartyTiming'];
  /** 預約時間，臺灣時間。 */
  time: string;
  channel: string;
  note: string;
  method: 'open' | 'password' | 'approval';
  password: string;
  allowUnlinked: boolean;
  /** 快速隊伍的席位數。一般隊伍在第二步設定。 */
  size: string;
}

export const emptyBasics: Basics = {
  kind: 'STANDARD',
  title: '',
  type: 'BOSS',
  raid: '',
  map: null,
  timing: 'IMMEDIATE',
  time: '',
  channel: '',
  note: '',
  method: 'open',
  password: '',
  allowUnlinked: true,
  size: String(MAX_SLOTS),
};

/** 空位的條件與備註。沒有職業代表不限職業，等級 null 代表不限。 */
export type Condition = Required<
  Pick<Schemas['PartySlotRequest'], 'job_class_ids' | 'min_level' | 'max_level' | 'note'>
>;
export type Seat = Condition & { character_id: string | null };

export const emptySeat: Seat = {
  job_class_ids: [],
  min_level: null,
  max_level: null,
  note: '',
  character_id: null,
};

/**
 * 建立房間的內容，密碼由送出的函式另外加入。seats 的第一席固定是房主，條件不送出。
 * 有 guildId 時建立公會隊伍，後端只支援一般隊伍。
 */
export function createRequest(basics: Basics, leaderId: string, seats: Seat[], guildId?: string) {
  const kind = guildId === undefined ? basics.kind : 'STANDARD';
  const quick = kind === 'QUICK';
  const scheduled = !quick && basics.timing === 'SCHEDULED';
  return {
    kind,
    ...(guildId === undefined
      ? { scope: 'PUBLIC' as const }
      : { scope: 'GUILD' as const, guild_id: guildId }),
    type: basics.type,
    leader_character_id: leaderId,
    title: basics.title.trim(),
    ...(basics.type === 'TRAINING'
      ? { target_map_id: basics.map }
      : { target_raid_id: basics.raid }),
    note: basics.note,
    channel: basics.channel.trim() || null,
    scheduled_at: scheduled ? (fromTaipei(basics.time) ?? null) : null,
    requires_password: basics.method === 'password',
    requires_approval: basics.method === 'approval',
    allow_unlinked: basics.allowUnlinked,
    slots: quick
      ? Array.from({ length: Number(basics.size) }, () => ({}))
      : [{}, ...seats.slice(1)],
  } satisfies CreateRequest;
}

/** 編輯房間時帶入的內容。後端不提供原本的密碼，一律留空。 */
export function basicsOf(party: Party): Basics {
  const { kind, title, type, target, timing, scheduled_at, channel, note } = party;
  return {
    ...emptyBasics,
    kind,
    title,
    type,
    raid: target.raid_target_id ?? '',
    map: target.map_id,
    timing,
    time: scheduled_at === null ? '' : toTaipei(scheduled_at),
    channel: channel ?? '',
    note,
    method: party.requires_password ? 'password' : party.requires_approval ? 'approval' : 'open',
    allowUnlinked: party.allow_unlinked,
  };
}

/** 編輯房間送出的內容，只包含改過的欄位，不覆蓋別人同時改過的設定。密碼由送出的函式另外加入。 */
export function updateRequest(before: Basics, after: Basics) {
  function changed(...fields: (keyof Basics)[]) {
    return fields.some((field) => after[field] !== before[field]);
  }
  const title = after.title.trim();
  const channel = after.channel.trim();
  const training = after.type === 'TRAINING';
  const scheduled = after.timing === 'SCHEDULED';
  return {
    ...(title !== before.title && { title }),
    // 三種目標只能有一種，其他兩種要明確清空。
    ...(changed('type', 'raid', 'map') && {
      type: after.type,
      target_map_id: training ? after.map : null,
      target_raid_id: training ? null : after.raid,
      target_custom_name: null,
    }),
    ...((changed('timing') || (scheduled && changed('time'))) && {
      scheduled_at: scheduled ? (fromTaipei(after.time) ?? null) : null,
    }),
    ...(channel !== before.channel && { channel: channel || null }),
    ...(changed('note') && { note: after.note }),
    ...(changed('method') && {
      requires_password: after.method === 'password',
      requires_approval: after.method === 'approval',
    }),
    ...(changed('allowUnlinked') && { allow_unlinked: after.allowUnlinked }),
  } satisfies UpdateRequest;
}

function conditionOf({ job_class_ids, min_level, max_level, note }: Condition): Condition {
  return { job_class_ids, min_level, max_level, note };
}

/** 送出的席位條件。快速隊伍的席位只有備註。 */
export function conditionRequest(kind: Party['kind'], condition: Condition) {
  return kind === 'QUICK' ? { note: condition.note } : conditionOf(condition);
}

/** 「調整空位」還沒儲存的修改。以席位編號記錄，名單變動後仍對得上。 */
export interface VacancyEdits {
  removed: string[];
  /** 新增的空位，依序接在最後。編號只在畫面上使用。 */
  added: string[];
  /** 改過的條件，包含新增的空位。 */
  conditions: Partial<Record<string, Condition>>;
}

export const noEdits: VacancyEdits = { removed: [], added: [], conditions: {} };

/** 名單變動後，捨棄已經有人或不存在的席位的修改，也不保留超過席位上限的新增空位。 */
export function rebaseEdits(edits: VacancyEdits, slots: Slot[]): VacancyEdits {
  const vacant = slots.flatMap(({ id, member }) => (member ? [] : [id]));
  const removed = edits.removed.filter((id) => vacant.includes(id));
  const added = edits.added.slice(0, MAX_SLOTS - slots.length + removed.length);
  return {
    removed,
    added,
    conditions: Object.fromEntries(
      Object.entries(edits.conditions).filter(([id]) => vacant.includes(id) || added.includes(id)),
    ),
  };
}

/** 套用修改後的席位，依新的順序重新編號。 */
export function editedSeats(slots: Slot[], { removed, added, conditions }: VacancyEdits) {
  return [
    ...slots.filter(({ id }) => !removed.includes(id)),
    ...added.map((id) => ({ ...emptySeat, id, is_open: true, member: null })),
  ].map((seat, index) => ({
    ...conditionOf(conditions[seat.id] ?? seat),
    id: seat.id,
    order: index + 1,
    is_open: seat.is_open,
    occupied: seat.member !== null,
  }));
}

/** 一次儲存所有席位的內容。後端以 base_slots 比對編輯期間是否有人加入或離開。 */
export function replaceRequest({ kind, revision, slots }: Party, edits: VacancyEdits) {
  return {
    revision,
    base_slots: slots.map(({ id, member }) => ({ id, member_id: member?.member_id ?? null })),
    slots: editedSeats(slots, edits).map((seat) => {
      const before = slots.find(({ id }) => id === seat.id);
      if (!before) return conditionRequest(kind, seat);
      const changed = JSON.stringify(conditionOf(before)) !== JSON.stringify(conditionOf(seat));
      return { id: seat.id, ...(changed && conditionRequest(kind, seat)) };
    }),
  } satisfies ReplaceRequest;
}

/** 修改後是否和原本不同。改回原樣時不算。 */
export function hasEdits(party: Party, edits: VacancyEdits) {
  return (
    JSON.stringify(replaceRequest(party, edits)) !== JSON.stringify(replaceRequest(party, noEdits))
  );
}
