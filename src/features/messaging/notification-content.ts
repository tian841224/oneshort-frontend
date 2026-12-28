import {
  Castle,
  Clock,
  DoorClosed,
  type LucideIcon,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
} from 'lucide-react';
import * as v from 'valibot';
import type { components } from '../../contract/openapi.gen';
import { eventCopy as copy } from './copy';

type Notification = components['schemas']['MessagingNotificationItem'];

const text = v.fallback(v.optional(v.pipe(v.string(), v.nonEmpty())), undefined);
/** 契約沒有定義各類通知的內容。只取用得到的欄位，格式不符的欄位當作沒有。 */
const dataSchema = v.fallback(
  v.object({
    party_id: text,
    party_title: text,
    guild_name: text,
    reason: text,
    close_reason: text,
    stage: text,
    status: text,
  }),
  {},
);

type Data = v.InferOutput<typeof dataSchema>;

function lookup(table: Partial<Record<string, string>>, key = '', fallback: string) {
  return (Object.hasOwn(table, key) ? table[key] : undefined) ?? fallback;
}

/** name 是觸發通知的角色，後端沒有提供時為 undefined。 */
const kinds: Record<
  Notification['type'],
  { icon: LucideIcon; text: (data: Data, name: string | undefined) => string }
> = {
  'party.application_created': { icon: UserPlus, text: (_, name) => copy.applied(name) },
  'party.member_joined': { icon: UserPlus, text: (_, name) => copy.joined(name) },
  'party.member_left': { icon: UserMinus, text: (_, name) => copy.left(name) },
  'party.member_kicked': { icon: UserMinus, text: () => copy.kicked },
  'party.member_removed': { icon: UserMinus, text: () => copy.removed },
  'party.application_accepted': { icon: UserCheck, text: () => copy.accepted },
  'party.application_rejected': { icon: UserX, text: () => copy.rejected },
  'party.application_auto_cancelled': {
    icon: UserX,
    text: ({ reason }) => lookup(copy.cancelReasons, reason, copy.cancelled),
  },
  'party.closed': {
    icon: DoorClosed,
    text: ({ close_reason }) => lookup(copy.closeReasons, close_reason, copy.closed),
  },
  'party.idle_warning': {
    icon: Clock,
    text: ({ stage }) => (stage === 'FINAL_WARNED' ? copy.closing : copy.hidden),
  },
  'guild.join_request_reviewed': {
    icon: Castle,
    text: ({ status }) => (status === 'ACCEPTED' ? copy.guildAccepted : copy.guildRejected),
  },
};

export interface NotificationContent {
  icon: LucideIcon;
  text: string;
  /** 隊伍或公會的名稱，後端沒有提供時為 undefined。 */
  place: string | undefined;
  /** 點選後前往的房間。沒有可以前往的畫面時為 undefined。 */
  partyId: string | undefined;
}

/** 通知在清單顯示的內容。不認得的類型為 undefined，後端可能先新增類型，也會留著已移除的類型。 */
export function notificationContent({
  type,
  data,
  actor,
}: Pick<Notification, 'type' | 'data' | 'actor'>): NotificationContent | undefined {
  if (!Object.hasOwn(kinds, type)) return undefined;
  const { icon, text } = kinds[type];
  const content = v.parse(dataSchema, data);
  return {
    icon,
    text: text(content, actor?.name),
    place: content.party_title ?? content.guild_name,
    partyId: content.party_id,
  };
}
