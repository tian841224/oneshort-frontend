import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { errorMessage, onSessionEvent } from '../../../shared/api';
import { sendChat } from '../../../shared/realtime';
import { rereadIdentity } from '../../identity';
import { chatCopy } from '../copy';
import { type Channel, lastMessage, rereadChat, updateChat } from '../queries';
import {
  addMessage,
  type ChatMessage,
  type ChatRequest,
  type Draft,
  isTooLong,
  returnDraft,
} from '../rules';

type Sender = ChatMessage['sender'];

/** 還沒有結果的訊息。 */
export interface Pending {
  /** 重送時沿用，後端以此辨識同一則訊息。 */
  id: string;
  body: string;
  tag: Draft['tag'];
  sender: Sender;
  /** 送出時的最後一則訊息。 */
  after: string | undefined;
  /** 曾因傳送太頻繁被拒，等倒數結束後自動重送。 */
  limited: boolean;
}

/**
 * 送出聊天室的訊息，並保留還沒有結果的訊息。
 * 無法送出時以 onReturn 交回內容與原因。身分或目前角色改變時也會交回，避免以另一個身分送出。
 */
export function useOutbox(
  channel: Channel,
  sender: Sender | null | undefined,
  onReturn: (draft: Draft, reason: string) => void,
) {
  const client = useQueryClient();
  const [pending, setPending] = useState<Pending[]>([]);
  const [lockedUntil, setLockedUntil] = useState(0);
  /** 還沒有結果的訊息與停止等待或重送的函式，以訊息的 ID 為鍵。 */
  const [active] = useState(() => new Map<string, { message: Pending; stop: () => void }>());

  function remove(id: string) {
    active.delete(id);
    setPending((list) => list.filter((item) => item.id !== id));
  }

  /** 全部放棄，內容依送出的順序交回。 */
  function giveUp(reason: string) {
    const messages = [...active.values()].map(({ message, stop }) => {
      stop();
      return { text: message.body, tag: message.tag };
    });
    active.clear();
    setLockedUntil(0);
    if (messages.length === 0) return;
    setPending([]);
    onReturn(messages.reduceRight(returnDraft, { text: '', tag: null }), reason);
  }

  function requestOf({ id, body, tag, sender }: Pending): ChatRequest {
    return {
      room: channel.room,
      client_msg_id: id,
      body,
      // 後端以它認定的目前角色發言，和畫面不同時會拒絕。
      sender_character_id: sender.id,
      ...(tag && { mention_character_id: tag.id }),
    };
  }

  function deliver(message: Pending) {
    const { id, body, tag, sender } = message;
    const stop = sendChat(requestOf(message), (error, ack) => {
      if (error?.retryAfterSeconds) {
        const ms = error.retryAfterSeconds * 1000;
        setLockedUntil(Date.now() + ms);
        setPending((list) =>
          list.map((item) => (item.id === id ? { ...item, limited: true } : item)),
        );
        const timer = window.setTimeout(() => {
          deliver(message);
        }, ms);
        active.set(id, {
          message,
          stop: () => {
            window.clearTimeout(timer);
          },
        });
        return;
      }
      if (error?.code === 'MESSAGING_CHAT_SENDER_MISMATCH') {
        // 其他還沒有結果的訊息也會因為同樣的原因被拒。
        giveUp(errorMessage(error));
        void rereadIdentity(client);
        return;
      }
      // 帳號看得到這支隊伍的聊天，但目前角色不在隊時不能發言。後端先檢查這一項才核對角色，
      // 因此其他分頁換成不在隊的角色時也會收到。
      if (channel.party && error?.code === 'ACCESS_FORBIDDEN') {
        giveUp(chatCopy.outsider);
        void rereadIdentity(client);
        return;
      }
      remove(id);
      if (ack)
        updateChat(client, channel, addMessage, {
          ...ack,
          body,
          sender,
          // 後端可能判定 tag 不成立，之後以即時事件的內容為準。
          mention: tag && { id: tag.id, name: tag.name },
        });
      else if (error?.code === 'MESSAGING_CHAT_CLIENT_ID_CONFLICT')
        void rereadChat(client, channel);
      else if (error) onReturn({ text: body, tag }, errorMessage(error));
    });
    active.set(id, { message, stop });
  }

  const identityChanged = useEffectEvent(() => {
    giveUp(chatCopy.identityChanged);
  });
  const senderId = sender?.id;
  useEffect(() => {
    const stop = onSessionEvent((reason) => {
      if (reason !== 'member-required') identityChanged();
    });
    return () => {
      stop();
      identityChanged();
    };
  }, [senderId]);

  return {
    pending,
    lockedUntil,
    /** 內容過長時不送出，回傳 false。 */
    send({ text: body, tag }: Draft, from: Sender) {
      const id = crypto.randomUUID();
      const after = lastMessage(client, channel);
      const message = { id, body, tag, sender: from, after, limited: false };
      if (isTooLong(requestOf(message))) return false;
      setPending((list) => [...list, message]);
      deliver(message);
      return true;
    },
  };
}
