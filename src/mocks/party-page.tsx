import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, vi } from 'vitest';
import { base, problem, type roles } from '../features/identity/fixtures';
import { jobs, party, room, seated } from '../features/party/fixtures';
import { setWidth } from './app';
import { FakeSocket } from './fake-socket';
import { server } from './server';

export type Party = ReturnType<typeof party>;

export const { id } = party(2);
export const path = '/parties/' + id;
export const KEY = /^[0-9a-f-]{36}$/;

/** 坐在席位上的角色。 */
export function mine(
  character: (typeof roles)['hoshino'],
  overrides: Parameters<typeof seated>[1] = {},
) {
  return { member: seated(character, overrides) };
}

/** 房間頁測試的共同環境，在測試檔最外層呼叫一次。預設未登入，大廳只有這間房。 */
export function setUpPartyPage() {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    server.use(
      http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')),
      http.get(base + '/catalog/job-classes', () =>
        HttpResponse.json({ items: jobs, next_cursor: null }),
      ),
      http.get(base + '/parties', () =>
        HttpResponse.json({ items: [room(2, party(2).title)], next_cursor: null }),
      ),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    sessionStorage.clear();
    setWidth(1024);
  });
}

export function as(
  viewer: Partial<Party['viewer']>,
  overrides: Partial<Party> = {},
  slots?: Party['slots'],
) {
  const initial = party(2, overrides, slots);
  return { ...initial, viewer: { ...initial.viewer, ...viewer } };
}

/** 每一席的文字，依席位順序，不含頭像等裝飾。 */
export function seats() {
  return within(screen.getByRole('list', { name: '隊伍成員' }))
    .getAllByRole('listitem')
    .map((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden]').forEach((decoration) => {
        decoration.remove();
      });
      return copy.textContent;
    });
}

export async function shown(heading: '隊伍詳情' | '隊伍房間' | '隊伍已關閉') {
  await screen.findByRole('heading', { name: heading });
}

export function socket() {
  act(() => {
    FakeSocket.last.accept();
  });
  return FakeSocket.last;
}

export function emit(type: string, data: object, place = 'party:' + id) {
  act(() => {
    FakeSocket.last.emit(type, data, place);
  });
}
