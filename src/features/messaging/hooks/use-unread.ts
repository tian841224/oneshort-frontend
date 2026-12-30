import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import type { OwnCharacter } from '../../identity';
import { type Channel, chatHistory, messagingKeys } from '../queries';

/**
 * 各聊天室的未讀則數，以及其中 tag 自己的則數，順序同 channels。
 * reading 是正在看的聊天室，讀到的訊息都算看過。看過的最後一則只記在這個分頁，第一次讀到的紀錄不算未讀。
 */
export function useUnread(
  channels: Channel[],
  own: OwnCharacter[] | undefined,
  reading: Channel | undefined,
) {
  const histories = useQueries({ queries: channels.map(chatHistory) });
  /** 看過的最後一則，以查詢鍵分辨聊天室與帳號。 */
  const [seen, setSeen] = useState<Record<string, number>>({});
  const rooms = channels.map((channel, index) => {
    const { messages, initial } = histories[index]?.data ?? {};
    const key = messagingKeys.chat(channel).join();
    // 訊息依抵達順序排列，最後一則不一定最新。
    const latest = Math.max(0, ...(messages ?? []).map(({ message_id }) => Number(message_id)));
    const last =
      channel.room === reading?.room ? latest : (seen[key] ?? (channel.guild ? 0 : latest));
    return { key, messages, last, initial };
  });
  const updated = rooms.filter(({ key, messages, last }) => messages && seen[key] !== last);
  const removed = Object.keys(seen).some((key) => !rooms.some((room) => room.key === key));
  if (updated.length > 0 || removed)
    setSeen(
      Object.fromEntries(
        rooms
          .filter(({ messages, key }) => messages !== undefined || key in seen)
          .map(({ key, last }) => [key, last]),
      ),
    );
  const isOwn = (character: string | undefined) => own?.some(({ id }) => id === character) ?? false;
  return rooms.map(({ messages = [], last, initial }) => {
    const unread = messages.filter(({ message_id, sender }) => {
      const id = Number(message_id);
      if (id <= last || isOwn(sender.id)) return false;
      return !initial || id > initial.through || initial.live.includes(message_id);
    });
    return {
      unread: unread.length,
      mentions: unread.filter(({ mention }) => isOwn(mention?.id)).length,
    };
  });
}
