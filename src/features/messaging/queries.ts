import { type QueryClient, useQuery } from '@tanstack/react-query';
import { canRead } from '../../shared/api';
import { getLobbyMessages } from './api';
import { type addMessage, type ChatMessage, mergeHistory } from './rules';

export const LOBBY = 'lobby';

export const messagingKeys = {
  chat: (room: string) => ['messaging', 'chat', room] as const,
};

const lobbyKey = messagingKeys.chat(LOBBY);

export function useLobbyMessages() {
  return useQuery({
    queryKey: lobbyKey,
    enabled: canRead,
    queryFn: async ({ client, signal }) => {
      const before = client.getQueryData<ChatMessage[]>(lobbyKey);
      const history = await getLobbyMessages(signal);
      return mergeHistory(history, before, client.getQueryData(lobbyKey));
    },
  });
}

export function rereadLobby(client: QueryClient) {
  return client.invalidateQueries({ queryKey: lobbyKey });
}

/** 上一次讀取失敗時一併重讀，否則看不出中間缺少訊息。 */
export function updateLobby(client: QueryClient, update: typeof addMessage, message: ChatMessage) {
  const query = client.getQueryCache().find<ChatMessage[]>({ queryKey: lobbyKey });
  if (query?.state.status !== 'error') {
    client.setQueryData<ChatMessage[]>(lobbyKey, (messages = []) => update(messages, message));
    return;
  }
  // setQueryData 會把查詢改成成功，失敗原因與限流倒數都會消失，並在期限內重讀。
  query.setState({ data: update(query.state.data ?? [], message) });
  if (query.state.fetchStatus !== 'fetching') void rereadLobby(client);
}

/** 目前最後一則訊息的 ID，用來分辨之後才出現的訊息。 */
export function lastLobbyMessage(client: QueryClient) {
  return client.getQueryData<ChatMessage[]>(lobbyKey)?.at(-1)?.message_id;
}
