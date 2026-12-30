import type { components } from '../../contract/openapi.gen';
import { sameGuildHtml } from '../../shared/text';

export type ChatMessage = components['schemas']['EventsChatMessageCreated'];

/** 要 tag 的發言者。 */
export interface Tag extends NonNullable<ChatMessage['mention']> {
  /** 點選的訊息。 */
  message_id: string;
}

/** 輸入框的內容。 */
export interface Draft {
  text: string;
  tag: Tag | null;
}

/** 去掉前後空白後的字數上限，以 Unicode 字元計算。 */
const MAX_LENGTH = 2000;
const GUILD_MAX_VISIBLE_LENGTH = 10000;
const GUILD_MAX_HTML_LENGTH = 20000;
/** 最多顯示的則數。歷史紀錄最多 100 則，其餘留給之後收到的訊息，避免往上看時舊訊息一直被移除。 */
const MAX_MESSAGES = 300;

export function isBlank(body: string) {
  return body.trim() === '';
}

export type ChatRequest = components['schemas']['MessagingSendChatRequest'];

export function isTooLong(request: ChatRequest) {
  const guild = /^guild:[^:]+$/.test(request.room);
  if (guild) {
    const html = request.body_html ?? '';
    if (Array.from(html).length > GUILD_MAX_HTML_LENGTH) return true;
    // 發言只接受純文字轉換產生的換行與三種實體，換行不算可見文字，每個實體算一字。
    const visible = html
      .replaceAll('<br>', '')
      .replace(/&(?:amp|lt|gt);/g, '_')
      .trim();
    if (Array.from(visible).length > GUILD_MAX_VISIBLE_LENGTH) return true;
  } else if (Array.from(request.body?.trim() ?? '').length > MAX_LENGTH) return true;
  // 連同操作與 ref 計算 UTF-8 位元組，避免後端因訊框過大關閉整條連線。
  const frame = JSON.stringify({ op: 'chat.send', ...request, ref: '9999999999' });
  return new TextEncoder().encode(frame).length > (guild ? 128 : 8) * 1024;
}

/** 帶入「@名稱」tag 訊息的發言者。一則訊息只能 tag 一人，因此取代先前帶入的。 */
export function tagSender({ text, tag }: Draft, { message_id, sender }: ChatMessage): Draft {
  const { id, name } = sender;
  const rest = tag ? text.replace('@' + tag.name + ' ', '').replace('@' + tag.name, '') : text;
  return { text: `@${name} ${rest}`, tag: { id, name, message_id } };
}

/** 修改輸入框的文字。刪掉「@名稱」就不再 tag 對方。 */
export function editDraft({ tag }: Draft, text: string): Draft {
  return { text, tag: tag && text.includes('@' + tag.name) ? tag : null };
}

/** 把沒有送出的內容放回輸入框，接在正在輸入的文字前面。兩邊 tag 的人不同時，以正在輸入的為準。 */
export function returnDraft(current: Draft, returned: Draft): Draft {
  return {
    text: [returned.text, current.text].filter(Boolean).join(' '),
    tag: current.tag ?? returned.tag,
  };
}

/** 送出的結果與即時事件會各帶來一次同一則訊息，以 message_id 去除重複。 */
export function addMessage(messages: ChatMessage[], message: ChatMessage) {
  return messages.some(({ message_id }) => message_id === message.message_id)
    ? messages
    : [...messages, message].slice(-MAX_MESSAGES);
}

/**
 * 加入即時事件的訊息，已有同一則時以事件的內容取代。
 * 送出的結果不含發言者與 tag，先以送出的內容顯示。後端判定 tag 不成立時，和事件的內容不同。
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
 * 保留的訊息改用紀錄中同一個角色的資料，改名後才不會新舊名稱並存。
 */
export function mergeHistory(
  history: ChatMessage[],
  before: ChatMessage[] = [],
  current: ChatMessage[] = [],
) {
  const known = new Set(before.map(({ message_id }) => message_id));
  const overlap = before.findIndex(({ message_id }) => message_id === history[0]?.message_id);
  const latest = new Map<string, Partial<ChatMessage['sender']>>();
  for (const { sender, mention } of history) {
    if (mention) latest.set(mention.id, { ...latest.get(mention.id), ...mention });
    latest.set(sender.id, sender);
  }
  const older = before.slice(0, Math.max(overlap, 0)).map((message) => ({
    ...message,
    sender: { ...message.sender, ...latest.get(message.sender.id) },
    mention: message.mention && {
      ...message.mention,
      name: latest.get(message.mention.id)?.name ?? message.mention.name,
    },
  }));
  return current
    .filter(({ message_id }) => !known.has(message_id))
    .reduce(addMessage, [...older, ...history])
    .slice(-MAX_MESSAGES);
}

/**
 * 送出的訊息是否已在列表。結果還沒抵達時沒有 message_id 可以對應，
 * 改看送出時的最後一則（after）之後，有沒有同一個角色說的相同內容。
 */
export function isListed(
  messages: ChatMessage[],
  {
    body,
    html,
    sender,
    after,
  }: Pick<ChatMessage, 'body' | 'sender'> & {
    html?: string | undefined;
    after: string | undefined;
  },
  initial?: { through: number; live: string[] },
) {
  return messages.some(
    (message) =>
      message.sender.id === sender.id &&
      Number(message.message_id) > Number(after ?? 0) &&
      // 首批歷史載入前送出時，舊紀錄裡的同一句話不能當成這次的推播。
      (!initial ||
        Number(message.message_id) > initial.through ||
        initial.live.includes(message.message_id)) &&
      (html !== undefined ? sameGuildHtml(message.body_html, html) : message.body === body),
  );
}
