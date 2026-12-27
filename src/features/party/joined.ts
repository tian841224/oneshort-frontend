import { useQuery, useQueryClient } from '@tanstack/react-query';
import { canRead } from '../../shared/api';
import { isRevoked, useRealtimeEvent } from '../../shared/realtime';
import { getJoinedParties } from './api';
import { useThrottledReread } from './events';
import { partyNotification } from './outcome';
import { partyKeys, useReadAs } from './queries';
import type { Room } from './room';

const none: Room[] = [];

/**
 * 帳號目前在隊的房間，不含已關閉的。未登入時 account 為 undefined，沒有房間。
 * 重新確認身分期間 confirmed 為 false，保留上次的結果但不讀取。
 * 在其他裝置加入時沒有事件通知，回到前景或重連後才會出現。
 */
export function useJoinedParties(account: string | undefined, confirmed: boolean) {
  const client = useQueryClient();
  const readAs = useReadAs();
  const queryKey = [...partyKeys.joined(), account ?? null];
  const { data: rooms = none } = useQuery({
    queryKey,
    queryFn: ({ signal }) => readAs(account, () => getJoinedParties(signal)),
    enabled: (query) => account !== undefined && confirmed && canRead(query),
  });
  const reread = useThrottledReread(partyKeys.joined());

  /** 名稱可能改變。 */
  function changed({ data }: { data: { party_id: string; revision: number } }) {
    if (rooms.some(({ id, revision }) => id === data.party_id && data.revision > revision))
      reread();
  }
  useRealtimeEvent('parties.changed', changed);
  useRealtimeEvent('party.updated', changed);
  useRealtimeEvent('notification.created', ({ data }) => {
    if (partyNotification(data)?.type === 'party.application_accepted') reread();
  });
  // 失去資格時立即移除，不等重讀。剛重新加入時，重讀後會再出現。
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    // 連續收到多則時，畫面還沒更新，因此以快取為準。
    const current = client.getQueryData<Room[]>(queryKey);
    const left = current?.filter(({ id }) => !isRevoked(data, `party:${id}:chat`));
    if (left?.length === current?.length && !client.isFetching({ queryKey })) return;
    client.setQueryData(queryKey, left);
    // 進行中的讀取可能帶回移除前的內容。
    void client.cancelQueries({ queryKey });
    reread();
  });
  return rooms;
}
