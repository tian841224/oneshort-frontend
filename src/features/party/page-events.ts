import { useQueryClient } from '@tanstack/react-query';
import { restartQueries } from '../../shared/api';
import {
  refetchType,
  useRealtimeEvent,
  useRealtimeRoom,
  useThrottledReread,
} from '../../shared/realtime';
import { partyKeys } from './access';
import { PUBLIC_ROOM, usePartyChanges, useRoomChanged } from './events';
import { type PartyNotification, partyNotification } from './outcome';
import type { OwnApplication, Participation, Party } from './room';

const applicationOutcomes = [
  'party.application_accepted',
  'party.application_rejected',
  'party.application_auto_cancelled',
];

/**
 * 我的隊伍與我的申請的即時更新，回傳重讀在隊房間的函式。
 * 在隊的房間有變動時，由 useJoinedParties 重讀。
 */
export function useMyPartyEvents(applications: OwnApplication[] | undefined) {
  const rereadRooms = useThrottledReread(partyKeys.myRooms());
  const rereadApplications = useThrottledReread(partyKeys.myApplications());
  useRealtimeRoom(PUBLIC_ROOM, () => {
    rereadRooms();
    rereadApplications();
  });
  // 本人是房主時，房間卡顯示本人的角色名稱。
  useRealtimeEvent('character.updated', rereadRooms);
  useRealtimeEvent('parties.changed', ({ data }) => {
    if (
      applications?.some(
        ({ party }) => party.id === data.party_id && data.revision > party.revision,
      )
    )
      rereadApplications();
  });
  useRealtimeEvent('notification.created', ({ data }) => {
    const { type = '' } = partyNotification(data) ?? {};
    if (applicationOutcomes.includes(type)) rereadApplications();
  });
  return rereadRooms;
}

/** 參與紀錄的即時更新。只有還在隊的房間會再改變。 */
export function useMyHistoryEvents(history: Participation[] | undefined) {
  const reread = useThrottledReread(partyKeys.myHistory());
  useRealtimeRoom(PUBLIC_ROOM, reread);
  useRoomChanged((data) => {
    if (history?.some(({ party_id, status }) => party_id === data.party_id && status === 'JOINED'))
      reread();
  });
  useRealtimeEvent('notification.created', ({ data }) => {
    if (partyNotification(data)?.type === 'party.application_accepted') reread();
  });
  useRealtimeEvent('subscription.revoked', reread);
}

/**
 * 房間頁的即時更新。房間本身的事件只有成員、管理者與看房者收得到，其他人靠公開房間或
 * 公會的變動，審核結果則靠個人通知。onNotified 在收到這間房的個人通知時呼叫。
 */
export function usePartyEvents(
  id: string,
  party: Party | undefined,
  onNotified: (notification: PartyNotification) => void,
) {
  const client = useQueryClient();

  const rereadQueue = useThrottledReread(partyKeys.queue(id));

  const refresh = usePartyChanges({ id, revision: party?.revision }, () => {
    const queryKey = partyKeys.applications(id);
    void restartQueries(client, { queryKey, refetchType: refetchType() });
  });
  const guild = party?.scope === 'GUILD' ? (party.guild_id ?? undefined) : undefined;
  // 重新核對單房期間，保留公開清單訂閱，不重建已撤銷的單房訂閱。
  useRealtimeRoom(guild ? undefined : PUBLIC_ROOM, () => {
    if (party) void refresh();
  });
  // 申請的變動不影響房間內容，只重讀管理者的待審申請。申請人可以一直申請再取消，因此合併重讀，
  // 避免用完管理者的讀取額度。
  function queued({ data }: { data: { party_id: string } }) {
    if (party && data.party_id === id) rereadQueue();
  }
  useRealtimeEvent('party.application_created', queued);
  useRealtimeEvent('party.application_cancelled', queued);
  useRealtimeEvent('notification.created', ({ data }) => {
    const notification = partyNotification(data);
    if (notification?.party_id !== id || notification.type === 'party.application_created') return;
    // 可能先收到單房撤銷，這時仍要接收本人的結果。重讀已在進行，不重啟查詢。
    onNotified(notification);
    if (party) void refresh();
  });
  // 角色資料改變時，房間不會另外收到事件。
  useRealtimeEvent('character.updated', ({ data }) => {
    if (party?.slots.some(({ member }) => member?.character?.id === data.character_id))
      void refresh();
  });
  const viewer = party?.viewer;
  return {
    /** 公會房所屬的公會，還沒入隊的成員靠它得知變動。 */
    guild,
    /** 可以訂閱時才有值。值改變時要重新訂閱。 */
    subscription:
      viewer?.is_member || viewer?.is_manager
        ? 'member'
        : viewer?.is_visitor
          ? 'visitor'
          : undefined,
    refresh,
  };
}
