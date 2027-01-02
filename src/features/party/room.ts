import type { components } from '../../contract/openapi.gen';
import { formatSchedule } from '../../shared/time/schedule';
import type { OwnCharacter } from '../identity';
import { roomCopy as copy } from './copy';

export type Room = components['schemas']['PartySummaryResponse'];
export type Party = Omit<components['schemas']['PartyDetailResponse'], 'password'>;
export type Slot = components['schemas']['PartySlotResponse'];
/** 本人送出的申請。 */
export type OwnApplication = components['schemas']['PartyMyApplicationResponse'];
/** 本人參與過的一間房。 */
export type Participation = components['schemas']['PartyHistoryItem'];
/** 管理者看到的待審申請。 */
export type Application = components['schemas']['PartyPendingApplicationResponse'];

/** 一間房的席位上限。 */
export const MAX_SLOTS = 6;

/** 在房間頁看不到內容而退回大廳的房間。 */
export interface BlockedRoom {
  id: string;
  /**
   * closed、removed 與 private 只說明原因，locked 與 expired 接著要求輸入密碼。
   * removed 是角色被踢出或移出後，就看不到這間房。
   * private 是需要密碼，但使用者沒有登入，也不是剛直接開啟網址。
   * expired 是原本看得到，之後密碼才改變。
   */
  reason: 'closed' | 'removed' | 'private' | 'locked' | 'expired';
}

/** 房間卡的標籤。 */
export type JoinMethod = ReturnType<typeof joinMethod> | 'hidden';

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

/**
 * 本人是不是這間房的房主。公開房間的管理者就是房主，公會房間的管理者可能只是公會幹部，
 * 要從席位比對。房主讓自己的其他角色加入時不用申請，也不受空位的條件限制。
 */
export function isPartyLeader(
  { scope, slots, viewer }: Party,
  characters: OwnCharacter[] | undefined = [],
) {
  return (
    viewer.is_manager &&
    (scope === 'PUBLIC' ||
      slots.some(
        ({ member }) =>
          member?.role === 'LEADER' && characters.some(({ id }) => id === member.character?.id),
      ))
  );
}

export function needsApplication(party: Party, characters: OwnCharacter[] | undefined) {
  return party.requires_approval && !isPartyLeader(party, characters);
}

/** 啟用中而且不在這支隊伍的角色。 */
export function spareCharacters({ slots }: Party, characters: OwnCharacter[]) {
  return characters.filter(
    ({ id, is_active }) => is_active && !slots.some(({ member }) => member?.character?.id === id),
  );
}
