import { useQueryClient } from '@tanstack/react-query';
import { useRealtimeEvent, useThrottledReread } from '../../shared/realtime';
import { statsKeys } from './queries';

/**
 * 事件已帶完整的人數，直接寫入快取。若每次都重讀，每個分頁會多一次請求，
 * 同一個 IP 的匿名使用者共用讀取額度，容易觸發限流。
 */
export function useOnlineCountEvents() {
  const client = useQueryClient();
  useRealtimeEvent('system.online_count', ({ data }) => {
    const queryKey = statsKeys.online();
    // 先取消進行中的讀取，避免較舊的結果晚到而蓋掉這次的人數。
    void client.cancelQueries({ queryKey, exact: true }).then(() => {
      client.setQueryData(queryKey, data.online_count);
    });
  });
}

/** 所有連線都會同時收到事件，而且人多時一直有人上下線，因此錯開時間並降低重讀的次數。 */
export function useOnlineCharactersEvents() {
  const reread = useThrottledReread(statsKeys.allCharacters(), {
    intervalMs: 30_000,
    spreadMs: 5000,
  });
  useRealtimeEvent('system.online_characters_changed', reread);
}
