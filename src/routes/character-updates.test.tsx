import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { publicRooms, server } from '../mocks/server';
import { advance, button, openApp } from '../mocks/app';
import { rows } from '../mocks/chat';
import { FakeSocket } from '../mocks/fake-socket';
import { seats } from '../mocks/party-page';
import { base, pendingResponse, roles, serveMember } from '../features/identity/fixtures';
import { historyUrl, said } from '../features/messaging/fixtures';
import type { ChatMessage } from '../features/messaging/rules';
import { party, room, seated, serveParty, slot } from '../features/party/fixtures';
import './-community';

const { hoshino, aoi } = roles;
const renamed = { ...hoshino, name: '星野澪', level: 160 };

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    // 臺灣時間 2026-12-24 20:50。
    now: new Date('2026-12-24T12:50:00Z'),
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** 開啟網站並連上即時連線，等到剛連上的讀取都結束。 */
async function open(path = '/') {
  await openApp(path);
  await within(screen.getByRole('banner')).findByText('星野凜');
  act(() => {
    FakeSocket.last.accept();
  });
  await advance(3000);
}

/** 後端送給本人的角色更新事件。 */
function updated({ id, name, player_code, job_class_id, level, is_active } = renamed) {
  act(() => {
    FakeSocket.last.emit(
      'character.updated',
      { character_id: id, name, player_code, job_class_id, level, is_active },
      'account:1',
    );
  });
}

const banner = () => screen.getByRole('banner').textContent;

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => {
    window.dispatchEvent(new Event('visibilitychange'));
  });
}

it('在其他裝置修改角色後，頂列與選單自動更新', async () => {
  const { update } = serveMember();
  await open();
  fireEvent.click(button(/星野凜/));
  await screen.findByRole('button', { name: '切換青嵐' });
  void update(hoshino.id, { name: '星野澪', level: 160 }, null);
  updated();
  await screen.findByRole('button', { name: /^編輯星野澪/ });
  expect(banner()).toContain('星野澪#AB123456');
  expect(screen.getByText(/主教 · Lv\. 160/)).toBeTruthy();
  void update(aoi.id, { name: '青空' }, null);
  updated({ ...aoi, name: '青空' });
  await screen.findByRole('button', { name: '切換青空' });
});

it('在其他裝置停用目前角色後，頂列改成沒有目前角色', async () => {
  const { update } = serveMember({ items: [hoshino] });
  await open();
  void update(hoshino.id, { is_active: false }, null);
  updated({ ...hoshino, is_active: false });
  await waitFor(() => {
    expect(banner()).not.toContain('星野凜');
  });
  expect(within(screen.getByRole('banner')).getByText('會員')).toBeTruthy();
});

it('角色清單第一次讀取途中修改角色時，不沿用修改前的清單', async () => {
  const { update, list } = serveMember();
  const { promise, resolve } = pendingResponse();
  list.mockImplementationOnce(() => promise);
  await open();
  expect(list).toHaveBeenCalledOnce();
  void update(aoi.id, { name: '青空' }, null);
  updated({ ...aoi, name: '青空' });
  await advance(500);
  resolve(HttpResponse.json({ items: [hoshino, aoi], next_cursor: null }));
  fireEvent.click(button(/星野凜/));
  await screen.findByRole('button', { name: '切換青空' });
  expect(screen.queryByText('青嵐')).toBeNull();
});

it('大廳列表的房主名稱跟著更新', async () => {
  serveMember();
  const own = (leader: typeof hoshino) => room(2, '菇菇練等', { leader });
  const state = { room: own(hoshino) };
  server.use(publicRooms(() => HttpResponse.json({ items: [state.room], next_cursor: null })));
  await open();
  const main = () => within(screen.getByRole('main'));
  await main().findByText('星野凜');
  state.room = own(renamed);
  updated();
  await main().findByText('星野澪');
  expect(main().queryByText('星野凜')).toBeNull();
});

it('房間席位上的角色更新名稱與等級，不在這間房的角色不重讀房間', async () => {
  serveMember();
  const initial = party(2, {}, [slot(5, { member: seated(hoshino) }), slot(6)]);
  const { state, read } = serveParty({
    ...initial,
    viewer: { ...initial.viewer, is_member: true },
  });
  await open('/parties/' + initial.id);
  await screen.findByRole('list', { name: '隊伍成員' });
  expect(seats()[1]).toContain('星野凜');
  read.mockClear();
  updated({ ...aoi, name: '青空' });
  await advance(3000);
  expect(read).not.toHaveBeenCalled();
  state.party = {
    ...state.party,
    slots: state.party.slots.map((item) =>
      item.slot_order === 5 ? { ...item, member: seated(renamed) } : item,
    ),
  };
  updated();
  await waitFor(() => {
    expect(seats()[1]).toContain('星野澪');
  });
  expect(seats()[1]).toContain('Lv. 160');
});

it('聊天室裡自己說過或被 tag 的訊息更新名稱，沒有這個角色的訊息時不重讀', async () => {
  serveMember();
  const history = (sender: ChatMessage['sender']) => [
    said(1, '大家好', { sender }),
    said(2, '一起嗎', { mention: { id: sender.id, name: sender.name } }),
  ];
  const state = { messages: history(hoshino) };
  const read = vi.fn();
  server.use(
    http.get(historyUrl, () => {
      read();
      return HttpResponse.json({ items: state.messages, next_cursor: null });
    }),
  );
  await open();
  await waitFor(() => {
    expect(rows()[1]).toContain('星野凜');
  });
  read.mockClear();
  updated({ ...aoi, name: '青空' });
  await advance(3000);
  expect(read).not.toHaveBeenCalled();
  state.messages = history(renamed);
  updated();
  await waitFor(() => {
    expect(rows()[1]).toContain('星野澪');
  });
});

it('聊天室裡只有別人 tag 自己的訊息時也更新，名稱和訊息的文字不同就不強調', async () => {
  serveMember();
  const tagged = ({ id, name }: typeof hoshino) => [
    said(1, '@星野凜 一起嗎', { mention: { id, name } }),
  ];
  const state = { messages: tagged(hoshino) };
  server.use(
    http.get(historyUrl, () => HttpResponse.json({ items: state.messages, next_cursor: null })),
  );
  await open();
  const emphasized = () => screen.queryByText('@星野凜', { selector: 'strong' });
  await waitFor(() => {
    expect(emphasized()).toBeTruthy();
  });
  state.messages = tagged(renamed);
  updated();
  await waitFor(() => {
    expect(emphasized()).toBeNull();
  });
  expect(rows()[1]).toContain('@星野凜 一起嗎');
});

it('分頁在背景時不重讀，回到前景才更新', async () => {
  const { update, list } = serveMember();
  const initial = party(2, {}, [slot(5, { member: seated(hoshino) }), slot(6)]);
  const { state, read: readParty } = serveParty({
    ...initial,
    viewer: { ...initial.viewer, is_visitor: true },
  });
  let messages = [said(1, '大家好', { sender: hoshino })];
  const readChat = vi.fn();
  const readMe = vi.fn();
  server.use(
    http.get(historyUrl, () => {
      readChat();
      return HttpResponse.json({ items: messages, next_cursor: null });
    }),
    http.get(base + '/me', () => {
      readMe();
      return undefined;
    }),
  );
  await open('/parties/' + initial.id);
  await screen.findByRole('list', { name: '隊伍成員' });
  await waitFor(() => {
    expect(rows()[1]).toContain('星野凜');
  });
  expect(seats()[1]).toContain('星野凜');
  setVisibility('hidden');
  const reads = [list, readMe, readChat, readParty];
  for (const read of reads) read.mockClear();
  void update(hoshino.id, { name: '星野澪', level: 160 }, null);
  messages = [said(1, '大家好', { sender: renamed })];
  state.party = {
    ...state.party,
    slots: state.party.slots.map((item) =>
      item.slot_order === 5 ? { ...item, member: seated(renamed) } : item,
    ),
  };
  updated();
  // 房間剛讀過 5 秒內不會因回到前景而重讀，要靠背景收到的事件標記過期。
  await advance(1000);
  for (const read of reads) expect(read).not.toHaveBeenCalled();
  setVisibility('visible');
  await waitFor(() => {
    expect(banner()).toContain('星野澪');
    expect(rows()[1]).toContain('星野澪');
    expect(seats()[1]).toContain('星野澪');
  });
});
