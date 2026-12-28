import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

/** 背景分頁只標記過期，回到前景時再重讀。 */
export function refetchType() {
  return document.visibilityState === 'visible' ? 'active' : 'none';
}

/**
 * 回傳有變動時呼叫的函式。連續變動時合併重讀，最多每 intervalMs 一次。
 * 所有連線同時收到的事件要設定 spreadMs，各自在這段時間內隨機延後第一次重讀。
 */
export function useThrottledReread(
  queryKey: QueryKey,
  { intervalMs = 2000, spreadMs = 0 }: { intervalMs?: number; spreadMs?: number } = {},
) {
  const client = useQueryClient();
  const changed = useRef(false);
  const timer = useRef<number>(undefined);

  function wait(ms: number) {
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (changed.current) refresh();
    }, ms);
  }
  function refresh() {
    wait(intervalMs);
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
    if (timer.current !== undefined) return;
    if (spreadMs) wait(Math.random() * spreadMs);
    else refresh();
  };
}
