import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { restartQueries } from '../../shared/api';
import {
  refetchType,
  useRealtimeEvent,
  useRealtimeRoom,
  useThrottledReread,
} from '../../shared/realtime';
import { type PartyNotification, partyNotification } from './outcome';
import { partyKeys } from './queries';
import type { Party } from './room';

const PUBLIC_ROOM = 'parties:public';

/** 公開房間有變動時重讀列表。 */
export function usePartyListEvents() {
  const schedule = useThrottledReread(partyKeys.lists());
  useRealtimeRoom(PUBLIC_ROOM, schedule);
  useRealtimeEvent('parties.changed', ({ room }) => {
    if (room === PUBLIC_ROOM) schedule();
  });
  // 列表顯示房主與隊員的角色資料，本人的角色可能在其中。
  useRealtimeEvent('character.updated', schedule);
}

/** 收到新的閒置提醒時重讀提醒與那間房。 */
export function useIdleEvents() {
  const client = useQueryClient();
  useRealtimeEvent('notification.created', ({ data }) => {
    const notification = partyNotification(data);
    if (notification?.type !== 'party.idle_warning') return;
    for (const queryKey of [partyKeys.idleWarnings(), partyKeys.detail(notification.party_id)])
      void client.invalidateQueries({ queryKey, refetchType: refetchType() });
  });
}

/** 房間有更新的版本時重讀詳情。事件由訂閱中的房間送來，onChanged 可以一併重讀其他內容。 */
export function usePartyChanges(
  { id, revision }: Pick<Party, 'id' | 'revision'>,
  onChanged?: () => void,
) {
  const client = useQueryClient();
  function reread() {
    onChanged?.();
    return client.invalidateQueries({
      queryKey: partyKeys.detail(id),
      refetchType: refetchType(),
    });
  }
  function changed({ data }: { data: { party_id: string; revision: number } }) {
    if (data.party_id === id && data.revision > revision) void reread();
  }
  useRealtimeEvent('parties.changed', changed);
  useRealtimeEvent('party.updated', changed);
  useRealtimeEvent('party.member_joined', changed);
  useRealtimeEvent('party.member_left', changed);
  useRealtimeEvent('party.status_changed', changed);
  useRealtimeEvent('party.closed', changed);
  return reread;
}

/**
 * 房間頁的即時更新。房間本身的事件只有成員、管理者與看房者收得到，
 * 其他人靠公開房間的變動，審核結果則靠個人通知。onNotified 在收到這間房的個人通知時呼叫。
 */
export function usePartyEvents(
  party: Party,
  onNotified: (notification: PartyNotification) => void,
) {
  const { id, viewer } = party;
  const client = useQueryClient();
  const [revoked, setRevoked] = useState(0);

  const rereadQueue = useThrottledReread(partyKeys.queue(id));

  const refresh = usePartyChanges(party, () => {
    const queryKey = partyKeys.applications(id);
    void restartQueries(client, { queryKey, refetchType: refetchType() });
  });
  useRealtimeRoom(PUBLIC_ROOM, () => void refresh());
  // 申請的變動不影響房間內容，只重讀管理者的待審申請。申請人可以一直申請再取消，因此合併重讀，
  // 避免用完管理者的讀取額度。
  function queued({ data }: { data: { party_id: string } }) {
    if (data.party_id === id) rereadQueue();
  }
  useRealtimeEvent('party.application_created', queued);
  useRealtimeEvent('party.application_cancelled', queued);
  useRealtimeEvent('notification.created', ({ data }) => {
    const notification = partyNotification(data);
    // 有人申請時，管理者已經收到房間的事件。
    if (notification?.party_id !== id || notification.type === 'party.application_created') return;
    onNotified(notification);
    void refresh();
  });
  // 角色資料改變時，房間不會另外收到事件。
  useRealtimeEvent('character.updated', ({ data }) => {
    if (party.slots.some(({ member }) => member?.character?.id === data.character_id))
      void refresh();
  });
  // 撤銷訂閱不一定代表失去資格，例如離隊後恢復看房。重讀後仍有資格就重新訂閱。
  useRealtimeEvent('subscription.revoked', () => {
    void refresh().then(() => {
      setRevoked((count) => count + 1);
    });
  });

  const role = viewer.is_member || viewer.is_manager ? 'member' : viewer.is_visitor && 'visitor';
  return {
    /** 可以訂閱時才有值。值改變時要重新訂閱。 */
    subscription: role ? role + String(revoked) : undefined,
    refresh,
  };
}
