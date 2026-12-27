import type { components } from '../../contract/openapi.gen';
import { partyNotification } from './outcome';

/** 後端在最後提醒滿 5 分鐘後才關閉房間。 */
export const FINAL_WARNING_SECONDS = 5 * 60;
/** 房間最久閒置 2 小時就會關閉，更早的提醒不必再查房間的現況。以最新的通知為準，因為裝置的時間可能不準。 */
const EXPIRED_MS = 2 * 60 * 60 * 1000;

export interface IdleWarning {
  /** 通知編號，分辨是不是同一次提醒。 */
  id: string;
  partyId: string;
  /** 關閉前的最後一次提醒。 */
  final: boolean;
  /** 送出的時間。 */
  at: number;
}

/**
 * 每間房取最新的提醒，最後提醒在前，其次是較早送出的。
 * 有人操作過房間後提醒就失效，通知仍會留著，因此要再依房間的現況判斷。
 */
export function latestWarnings(
  notifications: components['schemas']['MessagingNotificationItem'][],
) {
  const newest = Math.max(...notifications.map(({ created_at }) => Date.parse(created_at)));
  const warnings = new Map<string, IdleWarning>();
  for (const item of notifications) {
    const notification = partyNotification(item);
    if (notification?.type !== 'party.idle_warning') continue;
    const { party_id: partyId, stage } = notification;
    const at = Date.parse(item.created_at);
    if (at > newest - EXPIRED_MS && at > (warnings.get(partyId)?.at ?? 0))
      warnings.set(partyId, { id: item.id, partyId, final: stage === 'FINAL_WARNED', at });
  }
  return [...warnings.values()].sort((a, b) => Number(b.final) - Number(a.final) || a.at - b.at);
}
