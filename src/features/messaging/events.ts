import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../shared/api';
import { useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import {
  type Channel,
  type ChatHistory,
  lostChatAccess,
  messagingKeys,
  rereadChat,
  updateChat,
} from './queries';
import { receiveMessage } from './rules';

/** 事件已帶完整的訊息，直接寫入快取。每則都重讀會讓所有連線同時讀取歷史紀錄。 */
export function useChatEvents(channel: Channel, onAccessLost?: (id: string) => void) {
  const client = useQueryClient();
  const active = (channel.guild ?? channel.party)?.confirmed !== false;
  const membership = channel.guild;
  const joined = () => {
    void rereadChat(client, channel);
  };
  useRealtimeRoom(
    active && !channel.party ? channel.room : undefined,
    joined,
    membership
      ? (code) => {
          if (lostChatAccess(new ApiError({ status: 0, code }))) onAccessLost?.(membership.id);
        }
      : undefined,
  );
  useRealtimeEvent('chat.message_created', ({ room, data }) => {
    if (active && room === channel.room) updateChat(client, channel, receiveMessage, data);
  });
  // 訊息顯示發言者與被 tag 者的最新資料。背景分頁不處理，回到前景時會重讀。
  useRealtimeEvent('character.updated', ({ data: { character_id } }) => {
    const messages = client.getQueryData<ChatHistory>(messagingKeys.chat(channel))?.messages;
    const shown = messages?.some(
      ({ sender, mention }) => sender.id === character_id || mention?.id === character_id,
    );
    if (active && shown && document.visibilityState === 'visible') void rereadChat(client, channel);
  });
  return joined;
}
