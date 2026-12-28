import type { ChatMessage } from './rules';

export const historyUrl = 'http://localhost:8080/api/v3/lobby/messages';

/** 其他人在大廳說的話。時間為 2026-12-24 臺灣時間 20:46。 */
export function said(id: number, body: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    message_id: String(id),
    body,
    created_at: '2026-12-24T12:46:00Z',
    sender: {
      id: '01a23ecd-aaaa-7000-8000-000000000001',
      name: '白桃氣泡',
      player_code: null,
      job_class_id: 0,
      level: 141,
    },
    mention: null,
    ...overrides,
  };
}
