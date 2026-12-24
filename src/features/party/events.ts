import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { partyKeys } from './queries';

const PUBLIC_ROOM = 'parties:public';
const REFRESH_INTERVAL_MS = 2000;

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
    // 背景分頁只標記過期，回到前景時再重讀。
    const refetchType = document.visibilityState === 'visible' ? 'active' : 'none';
    void client.invalidateQueries({ queryKey, refetchType });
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
