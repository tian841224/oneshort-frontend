import * as v from 'valibot';
import type { components } from '../../contract/openapi.gen';
import type { OwnCharacter } from '../identity';
import { outcomeCopy as copy } from './copy';

/** 契約沒有定義各類通知的內容。只取用得到的欄位，格式不符的欄位當作沒有。 */
const contentSchema = v.object({
  party_id: v.string(),
  reason: v.fallback(v.optional(v.string()), undefined),
  stage: v.fallback(v.optional(v.string()), undefined),
  character_id: v.fallback(v.optional(v.string()), undefined),
  character_ids: v.fallback(v.optional(v.array(v.string())), undefined),
});

export interface PartyNotification extends v.InferOutput<typeof contentSchema> {
  type: components['schemas']['MessagingNotificationType'];
}

/** 不是隊伍的通知時為 undefined。 */
export function partyNotification({
  type,
  data,
}: Pick<components['schemas']['EventsNotificationCreated'], 'type' | 'data'>):
  PartyNotification | undefined {
  const { success, output } = v.safeParse(contentSchema, data);
  return success ? { type, ...output } : undefined;
}

/** 在房間頁說明本人的申請或席位為什麼消失。畫面本身已經看得出結果時為 undefined。 */
export function explain(
  { type, reason = '', character_id, character_ids = [] }: PartyNotification,
  characters: OwnCharacter[],
) {
  const names = characters
    .filter(({ id }) => id === character_id || character_ids.includes(id))
    .map(({ name }) => name)
    .join('、');
  switch (type) {
    case 'party.application_rejected':
      return copy.rejected;
    case 'party.application_auto_cancelled':
      return Object.hasOwn(copy.reasons, reason) ? copy.reasons[reason] : copy.cancelled;
    case 'party.member_kicked':
      return copy.kicked(names);
    case 'party.member_removed':
      return copy.removed(names);
    default:
      return undefined;
  }
}
