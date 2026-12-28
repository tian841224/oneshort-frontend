import { useQueryClient } from '@tanstack/react-query';
import { isRevoked, useRealtimeEvent, useThrottledReread } from '../../shared/realtime';
import { useRoomChanged } from './events';
import { partyNotification } from './outcome';
import { partyKeys, useMyRooms } from './queries';
import type { Room } from './room';

/** revoked 表示已經失去資格，還沒重讀。 */
type JoinedRoom = Room & { revoked?: true };

const none: Room[] = [];

function openRooms(rooms: JoinedRoom[]) {
  return rooms.filter(({ status, revoked }) => status !== 'CLOSED' && !revoked);
}

/**
 * 帳號目前在隊的房間，不含已關閉的。參數見 useMyRooms。
 * 在其他裝置加入時沒有事件通知，回到前景或重連後才會出現。
 */
export function useJoinedParties(account: string | undefined, confirmed: boolean) {
  const client = useQueryClient();
  const { data: rooms = none } = useMyRooms(account, { confirmed, select: openRooms });
  const reread = useThrottledReread(partyKeys.myRooms());

  useRoomChanged((data) => {
    if (rooms.some(({ id, revision }) => id === data.party_id && data.revision > revision))
      reread();
  });
  useRealtimeEvent('notification.created', ({ data }) => {
    if (partyNotification(data)?.type === 'party.application_accepted') reread();
  });
  // 失去資格時立即排除，不等重讀。剛重新加入時，重讀後會再出現。
  // 房間關閉時也會撤銷，因此只做記號，不從快取移除，「我的隊伍」才能一直顯示到重讀完成。
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    const queryKey = [...partyKeys.myRooms(), account ?? null];
    const revoked = ({ id }: Room) => isRevoked(data, `party:${id}:chat`);
    // 連續收到多則時，畫面還沒更新，因此以快取為準。
    const current = client.getQueryData<JoinedRoom[]>(queryKey);
    if (!current?.some(revoked) && !client.isFetching({ queryKey })) return;
    client.setQueryData<JoinedRoom[]>(
      queryKey,
      current?.map((room) => (revoked(room) ? { ...room, revoked: true } : room)),
    );
    // 進行中的讀取可能帶回撤銷前的內容。
    void client.cancelQueries({ queryKey });
    reread();
  });
  return rooms;
}
