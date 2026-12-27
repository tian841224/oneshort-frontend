import { act, fireEvent, screen, within } from '@testing-library/react';
import type { ChatMessage } from '../features/messaging/rules';
import { advance, button } from './app';
import { FakeSocket } from './fake-socket';

/** 後端因傳送太頻繁而拒絕，4 秒後才能再送。 */
export const LIMITED = {
  op: 'error',
  code: 'REQUEST_RATE_LIMITED',
  message: '',
  retry_after: 4,
};

/** 目前聊天室的輸入框與訊息，其他聊天室隱藏時不算在內。 */
export const input = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^傳訊息到/ });
export const log = () => screen.getByRole('log');

/** 每一列的文字，依畫面順序，不含頭像等裝飾。 */
export function rows() {
  return within(log())
    .queryAllByRole('listitem')
    .map((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden]').forEach((decoration) => {
        decoration.remove();
      });
      return Array.from(copy.querySelectorAll('span, time, p'), (part) => part.textContent).join(
        '｜',
      );
    });
}

export function receive(message: ChatMessage, room = 'lobby') {
  act(() => {
    FakeSocket.last.emit('chat.message_created', message, room);
  });
}

export function type(text: string) {
  fireEvent.change(input(), { target: { value: text } });
}

export function send(text?: string) {
  if (text !== undefined) type(text);
  fireEvent.click(button('送出'));
}

/** 後端對第 index 則送出的訊息的回覆，預設為最後一則。 */
export function reply(frame: object, index = -1) {
  act(() => {
    FakeSocket.last.receive({ ref: FakeSocket.last.chats.at(index)?.ref, ...frame });
  });
}

export function accept(id: number, index?: number) {
  reply({ op: 'ack', data: { message_id: String(id), created_at: '2026-12-24T12:50:00Z' } }, index);
}

export async function reconnect() {
  act(() => {
    FakeSocket.last.drop();
  });
  await advance(1000);
  act(() => {
    FakeSocket.last.accept();
  });
}
