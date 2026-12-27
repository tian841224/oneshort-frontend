import { useQueryClient } from '@tanstack/react-query';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { type Channel, rereadChat, updateChat } from './queries';
import { receiveMessage } from './rules';

/** 事件已帶完整的訊息，直接寫入快取。每則都重讀會讓所有連線同時讀取歷史紀錄。 */
export function useChatEvents(channel: Channel) {
  const client = useQueryClient();
  useRealtimeRoom(channel.room, () => void rereadChat(client, channel));
  useRealtimeEvent('chat.message_created', ({ room, data }) => {
    if (room === channel.room) updateChat(client, channel, receiveMessage, data);
  });
}
