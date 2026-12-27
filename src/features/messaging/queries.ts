import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { canRead } from '../../shared/api';
import { getLobbyMessages, getPartyMessages } from './api';
import { type addMessage, type ChatMessage, mergeHistory } from './rules';

/** 可以讀取與發言的聊天室。 */
export interface Channel {
  /** 訂閱與發言使用的房間名稱。 */
  room: string;
  /** 隊伍聊天才有。每個人能讀到的起點不同，因此內容依讀取的帳號分開保存。 */
  party?: {
    id: string;
    account: string;
    /** 已確認目前登入的是 account。確認前不讀取。 */
    confirmed: boolean;
  };
}

export const LOBBY: Channel = { room: 'lobby' };

export function partyChannel(party: NonNullable<Channel['party']>): Channel {
  return { room: `party:${party.id}:chat`, party };
}

export const messagingKeys = {
  chat: ({ room, party }: Channel) =>
    ['messaging', 'chat', room, ...(party ? [party.account] : [])] as const,
};

export function chatHistory(channel: Channel) {
  const queryKey = messagingKeys.chat(channel);
  const { party } = channel;
  return queryOptions({
    queryKey,
    enabled: (query: Parameters<typeof canRead>[0]) => party?.confirmed !== false && canRead(query),
    // 離隊或換帳號後立即丟棄，不留給之後的人。
    ...(party && { gcTime: 0 }),
    queryFn: async ({ client, signal }) => {
      const before = client.getQueryData<ChatMessage[]>(queryKey);
      const history = await (party ? getPartyMessages(party.id, signal) : getLobbyMessages(signal));
      return mergeHistory(history, before, client.getQueryData(queryKey));
    },
  });
}

export function rereadChat(client: QueryClient, channel: Channel) {
  return client.invalidateQueries({ queryKey: messagingKeys.chat(channel) });
}

/** 上一次讀取失敗時一併重讀，否則看不出中間缺少訊息。 */
export function updateChat(
  client: QueryClient,
  channel: Channel,
  update: typeof addMessage,
  message: ChatMessage,
) {
  const queryKey = messagingKeys.chat(channel);
  const query = client.getQueryCache().find<ChatMessage[]>({ queryKey });
  if (query?.state.status !== 'error') {
    client.setQueryData<ChatMessage[]>(queryKey, (messages = []) => update(messages, message));
    return;
  }
  // setQueryData 會把查詢改成成功，失敗原因與限流倒數都會消失，並在期限內重讀。
  query.setState({ data: update(query.state.data ?? [], message) });
  if (query.state.fetchStatus !== 'fetching') void rereadChat(client, channel);
}

/** 目前最後一則訊息的 ID，用來分辨之後才出現的訊息。 */
export function lastMessage(client: QueryClient, channel: Channel) {
  return client.getQueryData<ChatMessage[]>(messagingKeys.chat(channel))?.at(-1)?.message_id;
}
