import type { components } from '../../contract/openapi.gen';
import { api, ApiError, notifySessionExpired } from '../../shared/api';
import { sendChat } from '../../shared/realtime';
import type { ChatRequest } from './rules';

type ChatAck = components['schemas']['MessagingMessageAck'];

/** 只有空白的訊息不會儲存，回應沒有 ack。登入已失效時比照寫入請求開啟登入。 */
export function sendMessage(
  message: ChatRequest,
  onResult: (error: ApiError | null, ack?: ChatAck) => void,
) {
  return sendChat(message, (reply) => {
    if (!('code' in reply)) {
      onResult(null, reply.data);
      return;
    }
    // 即時連線的錯誤沒有 HTTP 狀態碼，轉成同一種錯誤以共用文案。
    onResult(
      new ApiError({
        status: 0,
        code: reply.code,
        detail: reply.message,
        retryAfterSeconds: reply.retry_after ?? null,
      }),
    );
    if (reply.code === 'ACCESS_SESSION_REQUIRED') notifySessionExpired();
  });
}

/** 最近 24 小時、最多 100 則，由舊到新，不分頁。 */
export async function getLobbyMessages(signal: AbortSignal) {
  const { data } = await api.GET('/lobby/messages', { signal });
  if (!data) throw new Error('大廳聊天紀錄缺少回應內容');
  return data.items;
}

/** 本人這次入隊後的訊息，範圍同大廳。沒有資格時回 404。 */
export async function getPartyMessages(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/parties/{partyId}/messages', {
    signal,
    params: { path: { partyId } },
  });
  if (!data) throw new Error('隊伍聊天紀錄缺少回應內容');
  return data.items;
}

/** 從最近七天的最新一百則往前分頁，每頁由舊到新。 */
export async function getGuildMessages(
  guildId: string,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/guilds/{guildId}/messages', {
    signal,
    params: { path: { guildId }, query: cursor === undefined ? {} : { cursor } },
  });
  if (!data) throw new Error('公會聊天紀錄缺少回應內容');
  return {
    items: data.items.map((message) => ({ ...message, mention: null })),
    next: data.next_cursor,
  };
}
