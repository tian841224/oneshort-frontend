import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { type PartyNotification, partyNotification } from './outcome';
import { partyKeys } from './queries';
import type { Party } from './room';

const PUBLIC_ROOM = 'parties:public';
const REFRESH_INTERVAL_MS = 2000;

/** 背景分頁只標記過期，回到前景時再重讀。 */
function refetchType() {
  return document.visibilityState === 'visible' ? 'active' : 'none';
}

/** 回傳有變動時呼叫的函式。連續變動時合併重讀，最多每 2 秒一次。 */
export function useThrottledReread(queryKey: QueryKey) {
  const client = useQueryClient();
  const changed = useRef(false);
  const timer = useRef<number>(undefined);

  function refresh() {
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (changed.current) refresh();
    }, REFRESH_INTERVAL_MS);
    // 還在讀取就等下一輪。取消重來會讓慢速網路一直讀不完，沿用這次的結果則可能漏掉讀取期間的變動。
    if (client.isFetching({ queryKey })) return;
    changed.current = false;
    void client.invalidateQueries({ queryKey, refetchType: refetchType() });
  }

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );
  return () => {
    changed.current = true;
    if (timer.current === undefined) refresh();
  };
}

/** 公開房間有變動時重讀列表。 */
export function usePartyListEvents() {
  const schedule = useThrottledReread(partyKeys.lists());
  useRealtimeRoom(PUBLIC_ROOM, schedule);
  useRealtimeEvent('parties.changed', ({ room }) => {
    if (room === PUBLIC_ROOM) schedule();
  });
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

  /** 第一次讀取還沒完成時，直接重讀只會沿用那次的結果，漏掉期間的變動，因此先取消。 */
  async function rereadApplications() {
    const queryKey = partyKeys.applications(id);
    await client.cancelQueries({ queryKey });
    await client.invalidateQueries({ queryKey, refetchType: refetchType() });
  }
  const refresh = usePartyChanges(party, () => void rereadApplications());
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
