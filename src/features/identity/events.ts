import { useQueryClient } from '@tanstack/react-query';
import { useRealtimeEvent } from '../../shared/realtime';
import { rereadIdentity } from './queries';

/** 本人的角色在任何裝置或分頁修改、停用或刪除時重讀。背景分頁不處理，回到前景時會重讀。 */
export function useCharacterEvents() {
  const client = useQueryClient();
  useRealtimeEvent('character.updated', () => {
    if (document.visibilityState === 'visible') void rereadIdentity(client);
  });
}
