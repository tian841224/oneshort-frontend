import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { partyKeys } from './queries';
import type { Party } from './room';

const PUBLIC_ROOM = 'parties:public';
const REFRESH_INTERVAL_MS = 2000;

/** 背景分頁只標記過期，回到前景時再重讀。 */
function refetchType() {
  return document.visibilityState === 'visible' ? 'active' : 'none';
}

/** 公開房間有變動時重讀列表。連續變動時合併，最多每 2 秒一次。 */
export function usePartyListEvents() {
  const client = useQueryClient();
  const changed = useRef(false);
  const timer = useRef<number>(undefined);

  function refresh() {
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (changed.current) refresh();
    }, REFRESH_INTERVAL_MS);
    const queryKey = partyKeys.lists();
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
  function schedule() {
    changed.current = true;
    if (timer.current === undefined) refresh();
  }
  useRealtimeRoom(PUBLIC_ROOM, schedule);
  useRealtimeEvent('parties.changed', ({ room }) => {
    if (room === PUBLIC_ROOM) schedule();
  });
}

/**
 * 房間頁的即時更新。房間本身的事件只有成員、管理者與看房者收得到，
 * 其他人靠公開房間的變動，審核結果則靠個人通知。
 */
export function usePartyEvents({ id, revision, viewer }: Party) {
  const client = useQueryClient();
  const [revoked, setRevoked] = useState(0);

  function refresh() {
    void client.invalidateQueries({
      queryKey: partyKeys.applications(id),
      refetchType: refetchType(),
    });
    return client.invalidateQueries({
      queryKey: partyKeys.detail(id),
      refetchType: refetchType(),
    });
  }
  function changed({ data }: { data: { party_id: string; revision: number } }) {
    if (data.party_id === id && data.revision > revision) void refresh();
  }
  useRealtimeRoom(PUBLIC_ROOM, () => void refresh());
  useRealtimeEvent('parties.changed', changed);
  useRealtimeEvent('party.updated', changed);
  useRealtimeEvent('party.member_joined', changed);
  useRealtimeEvent('party.member_left', changed);
  useRealtimeEvent('party.status_changed', changed);
  useRealtimeEvent('party.closed', changed);
  useRealtimeEvent('notification.created', ({ data: { data } }) => {
    if (data && typeof data === 'object' && 'party_id' in data && data.party_id === id) {
      void refresh();
    }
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
