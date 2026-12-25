import * as v from 'valibot';
import type { components } from '../../contract/openapi.gen';

const MAX_TARGET_LENGTH = 64;
const MAX_PASSWORD_LENGTH = 20;
const MAX_TITLE_LENGTH = 64;
const MAX_NOTE_LENGTH = 500;

function isLevel(level: number) {
  return Number.isInteger(level) && level >= 1 && level <= 200;
}

/** 輸入框的文字是否為有效等級，不接受 1e2 這類寫法。 */
export function isLevelText(text: string) {
  return /^\d+$/.test(text) && isLevel(Number(text));
}

/** 字數依後端規則以 Unicode 碼位計算，前後空白不計。只有空白代表不篩選，也算有效。 */
export function isTarget(target: string) {
  return Array.from(target.trim()).length <= MAX_TARGET_LENGTH && !target.includes('\0');
}

/** 房間名稱必填，字數以 Unicode 碼位計算，前後空白不計。 */
export function isTitle(title: string) {
  const { length } = Array.from(title.trim());
  return length > 0 && length <= MAX_TITLE_LENGTH;
}

export function isChannel(channel: string) {
  return /^\d{1,4}$/.test(channel);
}

/** 招募備註與空位備註的字數以 Unicode 碼位計算，前後空白也算。 */
export function isNote(note: string) {
  return Array.from(note).length <= MAX_NOTE_LENGTH;
}

/** 等級下限不可大於上限，null 表示不限。 */
export function isLevelRange(min: number | null, max: number | null) {
  return min === null || max === null || min <= max;
}

/** 預約時間必須晚於現在。 */
export function isUpcoming(iso: string, now = Date.now()) {
  return Date.parse(iso) > now;
}

type Slot = components['schemas']['PartySlotResponse'];
type Character = components['schemas']['PartyMemberCharacterResponse'];

/** 角色是否符合席位條件。職業只比對編號，不看轉職線。等級含上下限，null 表示不限。 */
export function fitsSlot(
  { job_class_id, level }: Pick<Character, 'job_class_id' | 'level'>,
  { job_class_ids, min_level, max_level }: Pick<Slot, 'job_class_ids' | 'min_level' | 'max_level'>,
) {
  return (
    (!job_class_ids.length || job_class_ids.includes(job_class_id)) &&
    level >= (min_level ?? 0) &&
    level <= (max_level ?? Infinity)
  );
}

/** 本人在這支隊伍而且可以離隊的角色。隊長不能離隊。 */
export function leavableCharacters<T extends Pick<Character, 'id'>>(
  characters: T[],
  slots: Pick<Slot, 'member'>[],
) {
  return characters.filter(({ id }) =>
    slots.some(({ member }) => member?.character?.id === id && member.role !== 'LEADER'),
  );
}

/** 房間密碼以 Unicode 碼位計算字數，前後空白也算。 */
export function isPasswordTooLong(password: string) {
  return Array.from(password).length > MAX_PASSWORD_LENGTH;
}

export function isPassword(password: string) {
  return password !== '' && !isPasswordTooLong(password);
}

/** 網址中的房間編號。格式不符時不送給後端。 */
export function isPartyId(id: string) {
  return v.is(v.pipe(v.string(), v.uuid()), id);
}

/** 無效值改為 undefined。鍵必須留在結果中，否則路由會把網址的原始值併回來。 */
function valid<const TSchema extends v.GenericSchema>(schema: TSchema) {
  return v.fallback(v.optional(schema), undefined);
}

export const lobbySearch = v.object({
  type: valid(v.picklist(['BOSS', 'GROUP', 'TRAINING'])),
  target: valid(v.pipe(v.string(), v.trim(), v.nonEmpty(), v.check(isTarget))),
  job_class_id: valid(v.pipe(v.number(), v.integer(), v.minValue(0))),
  level: valid(v.pipe(v.number(), v.check(isLevel))),
  time_scope: valid(v.literal('now')),
  status: valid(v.literal('RECRUITING')),
});

type LobbySearch = v.InferOutput<typeof lobbySearch>;
/** 已設定的篩選條件，欄位名稱與後端契約相同。 */
export type LobbyFilters = { [K in keyof LobbySearch]?: NonNullable<LobbySearch[K]> };

/** 只留下已設定的篩選欄位。路由的搜尋參數可能混有未經驗證的其他參數，不能直接送給後端。 */
export function lobbyFilters({
  type,
  target,
  job_class_id,
  level,
  time_scope,
  status,
}: LobbySearch): LobbyFilters {
  return {
    ...(type && { type }),
    ...(target && { target }),
    ...(job_class_id !== undefined && { job_class_id }),
    ...(level && { level }),
    ...(time_scope && { time_scope }),
    ...(status && { status }),
  };
}

/** 除了房間類型以外是否還有其他條件。只切換類型時，大廳仍顯示類型按鈕。 */
export function hasConditions({ target, job_class_id, level, time_scope, status }: LobbyFilters) {
  return [target, job_class_id, level, time_scope, status].some((value) => value !== undefined);
}
