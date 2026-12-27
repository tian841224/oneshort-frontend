import type { components } from '../../contract/openapi.gen';

export type ChatMessage = components['schemas']['EventsChatMessageCreated'];

/** 去掉前後空白後的字數上限，以 Unicode 字元計算。 */
const MAX_LENGTH = 2000;
/** 一次送出的資料超過 8 KiB 時，後端會直接關閉連線。保留 160 位元組給本文以外的欄位。 */
const MAX_BODY_BYTES = 8 * 1024 - 160;
/** 最多顯示的則數。歷史紀錄最多 100 則，其餘留給之後收到的訊息，避免往上看時舊訊息一直被移除。 */
const MAX_MESSAGES = 300;

export function isBlank(body: string) {
  return body.trim() === '';
}

export function isTooLong(body: string) {
  return (
    Array.from(body.trim()).length > MAX_LENGTH ||
    new TextEncoder().encode(JSON.stringify(body)).length > MAX_BODY_BYTES
  );
}

/** 送出的結果與即時事件會各帶來一次同一則訊息，以 message_id 去除重複。 */
export function addMessage(messages: ChatMessage[], message: ChatMessage) {
  return messages.some(({ message_id }) => message_id === message.message_id)
    ? messages
    : [...messages, message].slice(-MAX_MESSAGES);
}

/**
 * 加入即時事件的訊息，已有同一則時以事件的內容取代。
 * 送出的結果不含發言者，先以畫面上的目前角色顯示。其他分頁已切換角色時，和後端認定的不同。
 */
export function receiveMessage(messages: ChatMessage[], message: ChatMessage) {
  const same = ({ message_id }: ChatMessage) => message_id === message.message_id;
  return messages.some(same)
    ? messages.map((item) => (same(item) ? message : item))
    : addMessage(messages, message);
}

/**
 * 以重讀的紀錄取代開始讀取前的內容，並保留讀取期間抵達的訊息。
 * 紀錄只有最近的部分，更早的訊息仍相連時一併保留，正在看的內容才不會消失。
 */
export function mergeHistory(
  history: ChatMessage[],
  before: ChatMessage[] = [],
  current: ChatMessage[] = [],
) {
  const known = new Set(before.map(({ message_id }) => message_id));
  const overlap = before.findIndex(({ message_id }) => message_id === history[0]?.message_id);
  return current
    .filter(({ message_id }) => !known.has(message_id))
    .reduce(addMessage, [...before.slice(0, Math.max(overlap, 0)), ...history])
    .slice(-MAX_MESSAGES);
}

/**
 * 送出的訊息是否已在列表。結果還沒抵達時沒有 message_id 可以對應，
 * 改看送出時的最後一則（after）之後，有沒有同一個角色說的相同內容。
 */
export function isListed(
  messages: ChatMessage[],
  { body, sender, after }: Pick<ChatMessage, 'body' | 'sender'> & { after: string | undefined },
) {
  return messages.some(
    (message) =>
      message.body === body &&
      message.sender.id === sender.id &&
      Number(message.message_id) > Number(after ?? 0),
  );
}
