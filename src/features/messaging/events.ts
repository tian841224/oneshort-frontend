import { useQueryClient } from '@tanstack/react-query';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { LOBBY, rereadLobby, updateLobby } from './queries';
import { receiveMessage } from './rules';

/** 事件已帶完整的訊息，直接寫入快取。每則都重讀會讓所有連線同時讀取歷史紀錄。 */
export function useLobbyEvents() {
  const client = useQueryClient();
  useRealtimeRoom(LOBBY, () => void rereadLobby(client));
  useRealtimeEvent('chat.message_created', ({ room, data }) => {
    if (room === LOBBY) updateLobby(client, receiveMessage, data);
  });
}
