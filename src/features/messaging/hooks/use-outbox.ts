import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { errorMessage, onSessionEvent } from '../../../shared/api';
import { sendChat } from '../../../shared/realtime';
import { chatCopy } from '../copy';
import { type Channel, lastMessage, rereadChat, updateChat } from '../queries';
import { addMessage, type ChatMessage } from '../rules';

type Sender = ChatMessage['sender'];

/** 還沒有結果的訊息。 */
export interface Pending {
  /** 重送時沿用，後端以此辨識同一則訊息。 */
  id: string;
  body: string;
  sender: Sender;
  /** 送出時的最後一則訊息。 */
  after: string | undefined;
  /** 曾因傳送太頻繁被拒，等倒數結束後自動重送。 */
  limited: boolean;
}

/**
 * 送出聊天室的訊息，並保留還沒有結果的訊息。
 * 無法送出時以 onReturn 交回文字與原因。身分或目前角色改變時也會交回，避免以另一個身分送出。
 */
export function useOutbox(
  channel: Channel,
  sender: Sender | null | undefined,
  onReturn: (body: string, reason: string) => void,
) {
  const client = useQueryClient();
  const [pending, setPending] = useState<Pending[]>([]);
  const [lockedUntil, setLockedUntil] = useState(0);
  /** 停止等待或重送的函式，以訊息的 ID 為鍵。 */
  const [active] = useState(() => new Map<string, () => void>());

  function remove(id: string) {
    active.delete(id);
    setPending((list) => list.filter((item) => item.id !== id));
  }

  function deliver(message: Pending) {
    const { id, body } = message;
    const cancel = sendChat({ room: channel.room, client_msg_id: id, body }, (error, ack) => {
      if (error?.retryAfterSeconds) {
        const ms = error.retryAfterSeconds * 1000;
        setLockedUntil(Date.now() + ms);
        setPending((list) =>
          list.map((item) => (item.id === id ? { ...item, limited: true } : item)),
        );
        const timer = window.setTimeout(() => {
          deliver(message);
        }, ms);
        active.set(id, () => {
          window.clearTimeout(timer);
        });
        return;
      }
      remove(id);
      if (ack) updateChat(client, channel, addMessage, { ...ack, body, sender: message.sender });
      else if (error?.code === 'MESSAGING_CHAT_CLIENT_ID_CONFLICT')
        void rereadChat(client, channel);
      // 帳號看得到這支隊伍的聊天，但目前角色不在隊時不能發言。
      else if (channel.party && error?.code === 'ACCESS_FORBIDDEN')
        onReturn(body, chatCopy.outsider);
      else if (error) onReturn(body, errorMessage(error));
    });
    active.set(id, cancel);
  }

  const giveUp = useEffectEvent(() => {
    active.forEach((stop) => {
      stop();
    });
    active.clear();
    setLockedUntil(0);
    if (pending.length === 0) return;
    setPending([]);
    onReturn(pending.map(({ body }) => body).join(' '), chatCopy.identityChanged);
  });
  const senderId = sender?.id;
  useEffect(() => {
    const stop = onSessionEvent((reason) => {
      if (reason !== 'member-required') giveUp();
    });
    return () => {
      stop();
      giveUp();
    };
  }, [senderId]);

  return {
    pending,
    lockedUntil,
    send(body: string, from: Sender) {
      const id = crypto.randomUUID();
      const after = lastMessage(client, channel);
      const message = { id, body, sender: from, after, limited: false };
      setPending((list) => [...list, message]);
      deliver(message);
    },
  };
}
