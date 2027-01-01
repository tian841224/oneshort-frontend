import { focusManager, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { errorMessage, onSessionEvent } from '../../../shared/api';
import { useRealtimeReset } from '../../../shared/realtime';
import { guildHtml } from '../../../shared/text';
import { observeMe, rereadIdentity, useReadMeState } from '../../identity';
import { chatCopy } from '../copy';
import {
  type Channel,
  chatRequest,
  lastMessage,
  lostChatAccess,
  type OutgoingMessage,
  useSendMessage,
} from '../queries';
import { type ChatMessage, type Draft, isTooLong, returnDraft } from '../rules';

type Sender = ChatMessage['sender'];

/** 還沒有結果的訊息。 */
export interface Pending extends OutgoingMessage {
  /** 送出時的最後一則訊息。 */
  after: string | undefined;
  /** 曾因傳送太頻繁被拒，等倒數結束後自動重送。 */
  limited: boolean;
}

interface Delivery {
  message: Pending;
  stop: () => void;
  pause: (keepReply?: boolean) => void;
  resume: () => void;
}

/**
 * 送出聊天室的訊息，並保留還沒有結果的訊息。
 * 無法送出時以 onReturn 交回內容與原因。身分或目前角色改變時也會交回，避免以另一個身分送出。
 */
export function useOutbox(
  channel: Channel,
  sender: Sender | null | undefined,
  onReturn: (draft: Draft, reason: string) => void,
  onGuildAccessLost?: (id: string) => void,
) {
  const client = useQueryClient();
  const readMe = useReadMeState();
  const sendMessage = useSendMessage(channel);
  const [pending, setPending] = useState<Pending[]>([]);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [active] = useState(() => new Map<string, Delivery>());
  const paused = useRef(false);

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

  function wait(message: Pending, retryAt: number) {
    let timer: number | undefined;
    function stop() {
      window.clearTimeout(timer);
      timer = undefined;
    }
    function resume() {
      if (timer !== undefined) return;
      const remaining = retryAt - Date.now();
      if (remaining <= 0) {
        deliver(message);
        return;
      }
      timer = window.setTimeout(() => {
        deliver(message);
      }, remaining);
    }
    active.set(message.id, { message, stop, pause: stop, resume });
    // 背景核對期間才收到限流回覆，仍須等本次會籍確認才能重送。
    if (!paused.current) resume();
  }

  function deliver(message: Pending) {
    const { id, body, tag } = message;
    const stop = sendMessage(message, (error) => {
      // 隊聊發言被拒可能只是目前角色不在隊，其他角色仍有讀取資格。
      if (channel.guild && lostChatAccess(error)) {
        for (const item of active.values()) item.stop();
        active.clear();
        setPending([]);
        onGuildAccessLost?.(channel.guild.id);
        return;
      }
      if (error?.retryAfterSeconds) {
        const ms = error.retryAfterSeconds * 1000;
        setLockedUntil(Date.now() + ms);
        setPending((list) =>
          list.map((item) => (item.id === id ? { ...item, limited: true } : item)),
        );
        wait(message, Date.now() + ms);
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
      if (error)
        onReturn(
          { text: body, tag },
          channel.guild && error.code === 'MESSAGING_CHAT_MESSAGE_TOO_LONG'
            ? chatCopy.guildTooLong
            : errorMessage(error),
        );
    });
    active.set(id, { message, stop, pause: stop.pause, resume: stop.resume });
  }

  const identityChanged = useEffectEvent(() => {
    giveUp(chatCopy.identityChanged);
  });
  const inGuild = !!channel.guild;
  const pauseGuild = useCallback(
    (keepReply = false) => {
      if (!inGuild) return;
      paused.current = true;
      for (const item of active.values()) item.pause(keepReply);
    },
    [active, inGuild],
  );
  // 重連、切回前景或收到身分通知時，倒數可能在下次渲染前到期，須同步攔下重送。
  useRealtimeReset(pauseGuild);
  function canDeliver(character: string | undefined) {
    if (!channel.guild) return true;
    // 會籍同步通知可能早於上層傳入新角色。即使暫時沒有待送訊息，也要跟進身分核對。
    const { data, ready } = readMe();
    return (
      channel.guild.canSend &&
      ready &&
      data?.account.id === channel.guild.account &&
      data.character?.id === character
    );
  }
  const refresh = useEffectEvent(() => {
    if (!channel.guild) return;
    if (!canDeliver(sender?.id)) {
      pauseGuild(channel.guild.confirmed);
      return;
    }
    paused.current = false;
    for (const item of active.values()) {
      if (item.message.sender.id === sender?.id) item.resume();
    }
  });
  useLayoutEffect(() => {
    refresh();
  }, [channel.guild?.canSend, channel.guild?.confirmed, sender?.id]);
  useLayoutEffect(() => {
    if (!inGuild) return;
    return observeMe(client, () => {
      refresh();
    });
  }, [client, inGuild]);
  // 會籍重驗時的暫時空值不代表換人。確認後若真的換了角色，沿用同一套退回草稿流程。
  const [confirmedSender, setConfirmedSender] = useState(sender?.id);
  if (channel.guild?.confirmed && confirmedSender !== sender?.id) setConfirmedSender(sender?.id);
  const senderId = channel.guild ? confirmedSender : sender?.id;
  useLayoutEffect(() => {
    const stop = onSessionEvent((reason) => {
      if (reason === 'member-required') return;
      if (inGuild) pauseGuild();
      else identityChanged();
    });
    const stopFocus =
      inGuild &&
      focusManager.subscribe((focused) => {
        if (focused) pauseGuild();
      });
    return () => {
      stop();
      if (stopFocus) stopFocus();
      identityChanged();
    };
  }, [senderId, inGuild, pauseGuild]);

  return {
    pending,
    lockedUntil,
    /** 內容過長時不送出，回傳 false。 */
    send({ text: body, tag }: Draft, from: Sender) {
      const id = crypto.randomUUID();
      const after = lastMessage(client, channel);
      const html = channel.guild ? guildHtml(body) : undefined;
      const message = {
        id,
        body,
        html,
        tag: channel.guild ? null : tag,
        sender: from,
        after,
        limited: false,
      };
      if (isTooLong(chatRequest(channel, message))) return false;
      setPending((list) => [...list, message]);
      if (channel.guild && (paused.current || !canDeliver(from.id))) {
        pauseGuild(channel.guild.confirmed);
        wait(message, Date.now());
      } else deliver(message);
      return true;
    },
  };
}
