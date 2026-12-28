import { useQueryClient } from '@tanstack/react-query';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { type Channel, messagingKeys, rereadChat, updateChat } from './queries';
import { type ChatMessage, receiveMessage } from './rules';

/** 事件已帶完整的訊息，直接寫入快取。每則都重讀會讓所有連線同時讀取歷史紀錄。 */
export function useChatEvents(channel: Channel) {
  const client = useQueryClient();
  useRealtimeRoom(channel.room, () => void rereadChat(client, channel));
  useRealtimeEvent('chat.message_created', ({ room, data }) => {
    if (room === channel.room) updateChat(client, channel, receiveMessage, data);
  });
  // 訊息顯示發言者與被 tag 者的最新資料。背景分頁不處理，回到前景時會重讀。
  useRealtimeEvent('character.updated', ({ data: { character_id } }) => {
    const messages = client.getQueryData<ChatMessage[]>(messagingKeys.chat(channel));
    const shown = messages?.some(
      ({ sender, mention }) => sender.id === character_id || mention?.id === character_id,
    );
    if (shown && document.visibilityState === 'visible') void rereadChat(client, channel);
  });
}
