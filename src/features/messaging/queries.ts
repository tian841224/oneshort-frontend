import { type QueryClient, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useLayoutEffect } from 'react';
import { ApiError, canRead, isSessionEventPending, restartQueries } from '../../shared/api';
import { isRefreshPending } from '../../shared/realtime';
import { readPartyMessages } from '../party';
import { getGuildMessages, getLobbyMessages, sendMessage } from './api';
import { addMessage, type ChatMessage, type ChatRequest, type Draft, mergeHistory } from './rules';

interface Membership {
  id: string;
  account: string;
  confirmed: boolean;
}

interface GuildMembership extends Membership {
  /** 同帳號離會再加入時，房間名稱相同，但舊草稿與待送訊息不得沿用。 */
  joinedAt: string;
  /** 背景重讀會籍時保留原對話與訂閱，等確認是同一次入會才可發送。 */
  canSend: boolean;
}

/** 可以讀取與發言的聊天室。 */
export interface Channel {
  /** 訂閱與發言使用的房間名稱。 */
  room: string;
  party?: Membership;
  guild?: GuildMembership;
}

export const LOBBY: Channel = { room: 'lobby' };

export function partyChannel(party: Membership): Channel {
  return { room: `party:${party.id}:chat`, party };
}

export function guildChannel(guild: GuildMembership): Channel {
  return { room: `guild:${guild.id}`, guild };
}

/** 送出時的角色與內文，重送和補齊確認回覆都使用同一份資料。 */
export interface OutgoingMessage {
  /** 重送時沿用，後端以此辨識同一則訊息。 */
  id: string;
  body: string;
  /** 只在公會發言時送出，失敗仍交回原文。 */
  html: string | undefined;
  tag: Draft['tag'];
  sender: ChatMessage['sender'];
}

export function chatRequest(
  { room }: Channel,
  { id, body, html, tag, sender }: OutgoingMessage,
): ChatRequest {
  return {
    room,
    client_msg_id: id,
    ...(html === undefined ? { body } : { body_html: html }),
    // 後端以它認定的目前角色發言，和畫面不同時會拒絕。
    sender_character_id: sender.id,
    ...(tag && { mention_character_id: tag.id }),
  };
}

export function useSendMessage(channel: Channel) {
  const client = useQueryClient();
  return (message: OutgoingMessage, onSettled: (error: ApiError | null) => void) =>
    sendMessage(chatRequest(channel, message), (error, ack) => {
      // 相同編號已有其他內容，移除待送訊息後以後端紀錄為準。
      if (error?.code === 'MESSAGING_CHAT_CLIENT_ID_CONFLICT' && !error.retryAfterSeconds) {
        onSettled(null);
        void rereadChat(client, channel);
        return;
      }
      onSettled(error);
      if (!ack) return;
      const { body, html, sender, tag } = message;
      updateChat(client, channel, addMessage, {
        ...ack,
        ...(html === undefined ? { body } : { body_html: html }),
        sender,
        // 後端可能判定 tag 不成立，之後以即時事件的內容為準。
        mention: tag && { id: tag.id, name: tag.name },
      });
    });
}

export function lostChatAccess(error: unknown) {
  return (
    error instanceof ApiError &&
    ([401, 403, 404].includes(error.status) ||
      [
        'ACCESS_FORBIDDEN',
        'ACCESS_MEMBER_REQUIRED',
        'ACCESS_SESSION_REQUIRED',
        'GUILD_FORBIDDEN',
        'GUILD_NOT_FOUND',
        'GUILD_MEMBER_NOT_FOUND',
        'PARTY_NOT_FOUND',
        'IDENTITY_ACCOUNT_BANNED',
      ].includes(error.code ?? ''))
  );
}

const chatKey = (room: string, owner?: string, joinedAt?: string) =>
  ['messaging', 'chat', room, ...(owner ? [owner] : []), ...(joinedAt ? [joinedAt] : [])] as const;

export const messagingKeys = {
  chat: ({ room, party, guild }: Channel) =>
    chatKey(room, (party ?? guild)?.account, guild?.joinedAt),
};

export interface ChatHistory {
  messages: ChatMessage[];
  /** 只有成功讀取過的公會聊天才有，null 表示已讀完。 */
  next?: string | null;
  /** 首批歷史與即時訊息可能重疊。首批範圍內只有已收到推播的訊息要計入未讀。 */
  initial?: { through: number; live: string[] };
}

function guildHistory({ messages, next, ...state }: ChatHistory): ChatHistory {
  const unique = new Map(messages.map((item) => [item.message_id, item]));
  const ordered = [...unique.values()].sort(
    (a, b) =>
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      a.message_id.length - b.message_id.length ||
      a.message_id.localeCompare(b.message_id),
  );
  return {
    ...state,
    messages: ordered.slice(-100),
    ...(next !== undefined && { next: ordered.length >= 100 ? null : next }),
  };
}

/** 重連時從最新頁往回讀到原本已載入的起點，避免只補第一頁留下缺口。 */
async function refreshGuild(
  id: string,
  signal: AbortSignal,
  before: ChatHistory | undefined,
  latest: () => ChatHistory | undefined,
) {
  const oldest = before?.messages[0]?.message_id;
  const page = await getGuildMessages(id, undefined, signal);
  const messages: ChatMessage[] = page.items;
  let cursor = page.next;
  const used = new Set<string>();
  while (
    before?.next !== undefined &&
    cursor &&
    messages.length < 100 &&
    !messages.some((item) => item.message_id === oldest)
  ) {
    if (used.has(cursor)) throw new Error('公會聊天紀錄游標重複');
    used.add(cursor);
    const earlier = await getGuildMessages(id, cursor, signal);
    messages.unshift(...earlier.items);
    cursor = earlier.next;
  }
  const seen = new Set(
    before?.next === undefined ? [] : before.messages.map((message) => message.message_id),
  );
  const current = latest();
  const incoming = current?.messages.filter((message) => !seen.has(message.message_id)) ?? [];
  // 重讀只補到原本的起點。跨頁多讀的部分不能取代進行中的翻頁，已完成的翻頁則沿用最新游標。
  const start = messages.findIndex((message) => message.message_id === oldest);
  if (start >= 0 && cursor && before?.next && current?.next !== undefined) {
    messages.splice(0, start);
    cursor = current.next;
  }
  return guildHistory({
    messages: [...incoming, ...messages],
    next: cursor,
    initial: current?.initial ?? {
      through: Math.max(0, ...messages.map(({ message_id }) => Number(message_id))),
      live: incoming.map(({ message_id }) => message_id),
    },
  });
}

export function chatHistory(channel: Channel) {
  const queryKey = messagingKeys.chat(channel);
  const { party, guild } = channel;
  return queryOptions({
    queryKey,
    enabled: (query: Parameters<typeof canRead>[0]) =>
      (party ?? guild)?.confirmed !== false &&
      (!guild || (!isSessionEventPending() && !isRefreshPending())) &&
      canRead(query),
    // 離隊或換帳號後立即丟棄，不留給之後的人。
    ...((party ?? guild) && { gcTime: 0 }),
    queryFn: async ({ client, signal }) => {
      const latest = () => client.getQueryData<ChatHistory>(queryKey);
      const before = latest();
      if (guild) return refreshGuild(guild.id, signal, before, latest);
      const history = await (party
        ? readPartyMessages(client, party, queryKey, signal)
        : getLobbyMessages(signal));
      signal.throwIfAborted();
      return { messages: mergeHistory(history, before?.messages, latest()?.messages) };
    },
  });
}

/** 只有向上捲動才要求上一頁。分頁失敗保留目前內容與游標。 */
export function useChatHistory(channel: Channel) {
  const client = useQueryClient();
  const history = useQuery(chatHistory(channel));
  const key = messagingKeys.chat(channel);
  const cursor = history.data?.next;
  const { guild } = channel;
  const page = useQuery({
    queryKey: [...key, 'earlier', cursor],
    enabled: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (!cursor || !guild?.confirmed || isSessionEventPending()) return null;
      const older = await getGuildMessages(guild.id, cursor, signal);
      if (signal.aborted || isSessionEventPending()) return null;
      client.setQueryData<ChatHistory>(key, (current) =>
        current?.next === cursor
          ? guildHistory({
              ...current,
              messages: [...older.items, ...current.messages],
              next: older.next,
            })
          : current,
      );
      return null;
    },
  });
  const { room } = channel;
  const membership = guild ?? channel.party;
  const owner = membership?.account;
  const joinedAt = guild?.joinedAt;
  useLayoutEffect(() => {
    if (!owner) return;
    return () => {
      client.removeQueries({ queryKey: chatKey(room, owner, joinedAt) });
    };
  }, [client, owner, room, joinedAt]);
  useLayoutEffect(() => {
    if (owner && !membership.confirmed)
      void client.cancelQueries({ queryKey: chatKey(room, owner, joinedAt) });
  }, [client, owner, room, joinedAt, membership?.confirmed]);
  const { refetch } = page;
  const loadEarlier = useCallback(() => {
    void refetch();
  }, [refetch]);
  const earlier =
    cursor &&
    guild?.confirmed &&
    !history.isError &&
    !history.isFetching &&
    !page.isFetching &&
    !page.isError
      ? loadEarlier
      : undefined;
  return { history, page, earlier };
}

export function rereadChat(client: QueryClient, channel: Channel) {
  const filter = { queryKey: messagingKeys.chat(channel), exact: true };
  // 訂閱成功時，首批尚未完成的請求可能不含訂閱前的最後幾則訊息。
  return channel.guild ? restartQueries(client, filter) : client.invalidateQueries(filter);
}

/** 上一次讀取失敗時一併重讀，否則看不出中間缺少訊息。 */
export function updateChat(
  client: QueryClient,
  channel: Channel,
  update: typeof addMessage,
  message: ChatMessage,
) {
  const queryKey = messagingKeys.chat(channel);
  const query = client.getQueryCache().find<ChatHistory>({ queryKey, exact: true });
  const membership = channel.guild ?? channel.party;
  if (membership && (!query || !membership.confirmed || isSessionEventPending())) return;
  function append(current: ChatHistory = { messages: [] }) {
    const updated = { ...current, messages: update(current.messages, message) };
    const { initial } = current;
    const id = message.message_id;
    // 首批歷史可能先於同一則推播抵達。保留來源，讓待送列在確認回覆之前就能消除重複。
    if (initial && Number(id) <= initial.through && !initial.live.includes(id)) {
      updated.initial = { ...initial, live: [...initial.live, id] };
    }
    return channel.guild ? guildHistory(updated) : updated;
  }
  if (query?.state.status !== 'error') {
    client.setQueryData<ChatHistory>(queryKey, append);
    return;
  }
  // setQueryData 會把查詢改成成功，失敗原因與限流倒數都會消失，並在期限內重讀。
  query.setState({ data: append(query.state.data) });
  if (query.state.fetchStatus !== 'fetching') void rereadChat(client, channel);
}

/** 目前最後一則訊息的 ID，用來分辨之後才出現的訊息。 */
export function lastMessage(client: QueryClient, channel: Channel) {
  return client.getQueryData<ChatHistory>(messagingKeys.chat(channel))?.messages.at(-1)?.message_id;
}
