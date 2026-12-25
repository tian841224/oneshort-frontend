import type { components } from '../../contract/openapi.gen';
import { fromTaipei } from '../../shared/time/schedule';

type Schemas = components['schemas'];
type CreateRequest = Schemas['PartyCreatePartyRequest'];

export const MAX_SLOTS = 6;

/** 建房第一步的欄位。文字欄位保存輸入框的內容，送出前才轉換。 */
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

/** 建立房間的內容，密碼由送出的函式另外加入。seats 的第一席固定是房主，條件不送出。 */
export function createRequest(basics: Basics, leaderId: string, seats: Seat[]) {
  const quick = basics.kind === 'QUICK';
  const scheduled = !quick && basics.timing === 'SCHEDULED';
  return {
    kind: basics.kind,
    scope: 'PUBLIC',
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
