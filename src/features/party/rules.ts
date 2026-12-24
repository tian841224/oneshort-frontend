import * as v from 'valibot';

const MAX_TARGET_LENGTH = 64;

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
