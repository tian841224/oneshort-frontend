import type { components } from '../../contract/openapi.gen';
import { formatSchedule } from '../../shared/time/schedule';
import type { OwnCharacter } from '../identity';
import { roomCopy as copy } from './copy';

export type Room = components['schemas']['PartySummaryResponse'];
export type Party = Omit<components['schemas']['PartyDetailResponse'], 'password'>;
export type Slot = components['schemas']['PartySlotResponse'];

/** 人數包含手動佔位。已滿的房間不再顯示加入方式。 */
export function joinMethod(
  room: Pick<Room, 'member_count' | 'slot_count' | 'requires_password' | 'requires_approval'>,
) {
  if (room.member_count >= room.slot_count) return 'full';
  if (room.requires_password) return 'password';
  return room.requires_approval ? 'approval' : 'open';
}

export function departure({ scheduled_at }: Pick<Room, 'scheduled_at'>, immediate = copy.now) {
  return scheduled_at === null ? immediate : formatSchedule(scheduled_at);
}

/** 啟用中而且不在這支隊伍的角色。 */
export function spareCharacters({ slots }: Party, characters: OwnCharacter[]) {
  return characters.filter(
    ({ id, is_active }) => is_active && !slots.some(({ member }) => member?.character?.id === id),
  );
}
