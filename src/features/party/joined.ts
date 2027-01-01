import { useEffect, useEffectEvent } from 'react';
import { useRealtimeEvent, useThrottledReread } from '../../shared/realtime';
import type { JoinedRoom } from './access';
import { useRoomChanged } from './events';
import { partyNotification } from './outcome';
import { partyKeys, useMyRooms } from './queries';

const none: JoinedRoom[] = [];

function openRooms(rooms: JoinedRoom[]) {
  return rooms.filter(({ status }) => status !== 'CLOSED');
}

/**
 * 帳號目前在隊的房間，不含已關閉的。參數見 useMyRooms。
 * 在其他裝置加入時沒有事件通知，回到前景或重連後才會出現。
 */
export function useJoinedParties(account: string | undefined, confirmed: boolean) {
  const { data: opened = none } = useMyRooms(account, { confirmed, select: openRooms });
  const rooms = opened.filter(({ revoked }) => !revoked);
  const reread = useThrottledReread(partyKeys.myRooms());

  useRoomChanged((data) => {
    if (rooms.some(({ id, revision }) => id === data.party_id && data.revision > revision))
      reread();
  });
  useRealtimeEvent('notification.created', ({ data }) => {
    if (partyNotification(data)?.type === 'party.application_accepted') reread();
  });
  // 失去隊聊的房間重讀後可能又遭拒，合併重讀才不會連續送出。
  const revoked = opened.length > rooms.length;
  const confirm = useEffectEvent(reread);
  useEffect(() => {
    if (revoked) confirm();
  }, [revoked]);
  return { parties: rooms };
}
