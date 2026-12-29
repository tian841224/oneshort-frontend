import * as v from 'valibot';
import type { components } from '../../contract/openapi.gen';

/** 合併各類隊伍通知用得到的欄位，格式不符的欄位當作沒有。 */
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
