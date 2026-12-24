import type { components } from '../../contract/openapi.gen';
import { formatSchedule } from '../../shared/time/schedule';
import { roomCopy as copy } from './copy';

export type Room = components['schemas']['PartySummaryResponse'];

/** 人數包含手動佔位。已滿的房間不再顯示加入方式。 */
export function joinMethod(room: Room) {
  if (room.member_count >= room.slot_count) return 'full';
  if (room.requires_password) return 'password';
  return room.requires_approval ? 'approval' : 'open';
}

export function departure({ scheduled_at }: Room, immediate = copy.now) {
  return scheduled_at === null ? immediate : formatSchedule(scheduled_at);
}
