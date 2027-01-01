import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, errorMessage, useRetrySeconds } from '../../../shared/api';
import { ReadError } from '../../../shared/ui/read-error';
import {
  type OwnCharacter,
  useIsSwitchingCharacter,
  type useMe,
  useRequestIdentity,
} from '../../identity';
import { chatCopy as copy } from '../copy';
import { PartySubscription } from '../../party';
import { useChatEvents } from '../events';
import { useOutbox } from '../hooks/use-outbox';
import { type Channel, lostChatAccess, useChatHistory } from '../queries';
import { type ChatMessage, type Draft, editDraft, isBlank, returnDraft, tagSender } from '../rules';
import { Composer } from './composer';
import { MessageList } from './message-list';
import { MessagesSkeleton } from './messages-skeleton';

const tooLong = new ApiError({ status: 0, code: 'MESSAGING_CHAT_MESSAGE_TOO_LONG' });
const noCharacter = new ApiError({ status: 0, code: 'IDENTITY_CURRENT_CHARACTER_REQUIRED' });

/** 一個聊天室，填滿外層剩下的高度。切換到其他聊天室時只隱藏，草稿與捲動位置才會保留。 */
export function Conversation({
  channel,
  title,
  onGuildAccessLost,
  hidden,
  me,
  own,
}: {
  channel: Channel;
  title: string;
  onGuildAccessLost?: ((id: string) => void) | undefined;
  hidden: boolean;
  me: ReturnType<typeof useMe>['data'];
  own: OwnCharacter[] | undefined;
}) {
  const joined = useChatEvents(channel, onGuildAccessLost);
  const { history, page, earlier } = useChatHistory(channel);
  const denied = lostChatAccess(history.error) || lostChatAccess(page.error);
  const deniedGuild = denied ? channel.guild?.id : undefined;
  const lost = useEffectEvent((id: string) => onGuildAccessLost?.(id));
  useLayoutEffect(() => {
    if (deniedGuild) lost(deniedGuild);
  }, [deniedGuild]);
  const requestIdentity = useRequestIdentity();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>({ text: '', tag: null });
  const [error, setError] = useState<string>();
  // 後端以收到當下的目前角色發言。切換有結果前不知道會是哪一個，不能送出或重送。
  const switching = useIsSwitchingCharacter();
  const outbox = useOutbox(
    channel,
    switching ? null : me?.character,
    (returned, reason) => {
      setDraft((current) => returnDraft(current, returned));
      setError(reason);
    },
    onGuildAccessLost,
  );
  const seconds = useRetrySeconds(outbox.lockedUntil);

  // 固定不變，輸入文字時訊息列表才不必重新繪製。
  const tag = useCallback((message: ChatMessage) => {
    setDraft((current) => tagSender(current, message));
    setError(undefined);
    input.current?.focus();
  }, []);

  function send() {
    if (isBlank(draft.text)) return;
    if (channel.guild && draft.text.includes('\0')) {
      setError(errorMessage(new ApiError({ status: 0, code: 'REQUEST_VALIDATION_FAILED' })));
      return;
    }
    if (!me) {
      requestIdentity();
      return;
    }
    if (!me.character || !outbox.send(draft, me.character)) {
      setError(
        me.character && channel.guild
          ? copy.guildTooLong
          : errorMessage(me.character ? tooLong : noCharacter),
      );
      return;
    }
    setDraft({ text: '', tag: null });
    setError(undefined);
  }

  if (denied && (channel.guild ?? channel.party)) return null;
  return (
    <section hidden={hidden} className="flex min-h-0 flex-1 flex-col">
      {channel.party?.confirmed && (
        <PartySubscription
          account={channel.party.account}
          partyId={channel.party.id}
          chat
          onJoined={joined}
        />
      )}
      <h2 className="sr-only">{title}</h2>
      {history.isError && <ReadError query={history} onRetry={history.refetch} />}
      {history.isPending && outbox.pending.length === 0 ? (
        <MessagesSkeleton />
      ) : (
        <MessageList
          label={
            channel.guild
              ? copy.guildMessages
              : channel.party
                ? copy.partyMessages
                : copy.lobbyMessages
          }
          roles={!channel.party && !channel.guild}
          messages={history.data?.messages}
          initial={history.data?.initial}
          earlier={earlier}
          failedPage={page.isError ? page : undefined}
          own={own}
          pending={outbox.pending}
          limited={seconds > 0}
          tagged={draft.tag?.message_id}
          onTag={channel.guild ? undefined : tag}
        />
      )}
      <Composer
        input={input}
        label={channel.guild ? copy.guildInput : channel.party ? copy.partyInput : copy.lobbyInput}
        guildTitle={channel.guild ? title : undefined}
        draft={draft.text}
        error={error}
        seconds={seconds}
        // 還不知道是誰時無法判斷要送出或先登入。
        ready={me !== undefined && !switching && channel.guild?.canSend !== false}
        onChange={(text) => {
          setDraft((current) => editDraft(current, text));
          setError(undefined);
        }}
        onSend={send}
      />
    </section>
  );
}
