import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  base,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { idleNotice, party, serveParty, slot } from '../features/party/fixtures';
import { advance, button, dialog, openApp } from '../mocks/app';
import { FakeSocket } from '../mocks/fake-socket';
import {
  as,
  emit,
  id,
  KEY,
  mine,
  type Party,
  path,
  setUpPartyPage,
  shown,
  socket,
} from '../mocks/party-page';
import { server } from '../mocks/server';
import { notifySessionChanged } from '../shared/api';

const TITLE = '你還在隊伍裡嗎？';
const hiding: Partial<Party> = { status: 'HIDDEN', hidden_reason: 'IDLE' };

setUpPartyPage();

/** 本人（星野凜）在隊，因閒置而隱藏的房間。 */
function idle(overrides: Partial<Party> = {}) {
  return as({ is_member: true }, { ...hiding, ...overrides }, [slot(5, mine(roles.hoshino))]);
}

/** 個人通知列表，之後改變 items 就是收到新的通知。 */
function serveNotices(...items: ReturnType<typeof idleNotice>[]) {
  const state = { items };
  const list = vi.fn<(query: string) => Response>(() =>
    HttpResponse.json({ items: state.items, next_cursor: null }),
  );
  server.use(
    http.get(base + '/me/notifications', ({ request }) =>
      list(new URL(request.url).search.slice(1)),
    ),
  );
  return { state, list };
}

function notify({ id: notification_id, ...notice }: ReturnType<typeof idleNotice>) {
  emit('notification.created', { notification_id, ...notice }, 'account:1');
}

async function asked() {
  await screen.findByRole('dialog', { name: TITLE });
  return dialog(TITLE);
}

async function closed() {
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull();
  });
}

function press(name: string) {
  fireEvent.click(dialog(TITLE).getByRole('button', { name }));
}

describe('跳出閒置確認', () => {
  it('在大廳也會跳出，按我還在後送出一次並關閉', async () => {
    serveMember();
    const { confirm, read } = serveParty(idle());
    const { list } = serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    const prompt = await asked();
    expect(prompt.getByText('菇菇練等，歡迎新手')).toBeTruthy();
    expect(prompt.getByText('太久沒有動靜，房間已暫時隱藏。')).toBeTruthy();
    expect(prompt.queryByText(/關閉/)).toBeNull();
    expect(list).toHaveBeenCalledWith('limit=100');
    const before = read.mock.calls.length;
    press('我還在');
    await closed();
    expect(confirm.mock.calls).toEqual([[expect.stringMatching(KEY)]]);
    expect(read.mock.calls.length).toBeGreaterThan(before);
  });

  it('在房間頁確認後恢復公開', async () => {
    serveMember();
    serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp(path);
    await asked();
    expect(screen.getByText('閒置')).toBeTruthy();
    press('我還在');
    await closed();
    expect(screen.getByText('已入隊')).toBeTruthy();
  });

  it('使用期間收到提醒時跳出', async () => {
    serveMember();
    const { state } = serveParty(idle({ status: 'RECRUITING', hidden_reason: null }));
    const notices = serveNotices();
    await openApp(path);
    await screen.findByText('已入隊');
    socket();
    expect(screen.queryByRole('dialog')).toBeNull();
    state.party = idle({ revision: 2 });
    const notice = idleNotice(id, 'WARNED');
    notices.state.items = [notice];
    notify(notice);
    await asked();
  });

  it('先前的提醒已經失效，同一間房再次提醒時重讀房間後跳出', async () => {
    serveMember();
    const { state, read } = serveParty(idle({ status: 'RECRUITING', hidden_reason: null }));
    const notices = serveNotices(idleNotice(id, 'WARNED', 70));
    await openApp();
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
    });
    socket();
    state.party = idle({ revision: 2 });
    const notice = idleNotice(id, 'WARNED');
    notices.state.items = [notice, ...notices.state.items];
    notify(notice);
    await asked();
  });

  it('斷線期間錯過提醒，重新連線後跳出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    serveParty(idle());
    const notices = serveNotices();
    await openApp();
    await screen.findByRole('button', { name: /菇菇練等/ });
    socket();
    act(() => {
      FakeSocket.last.drop();
    });
    notices.state.items = [idleNotice(id, 'WARNED', 3)];
    await advance(10_000);
    socket();
    await advance(10_000);
    await asked();
  });

  it('分頁在背景時收到提醒，回到前景後跳出', async () => {
    serveMember();
    const { state } = serveParty(idle({ status: 'RECRUITING', hidden_reason: null }));
    const notices = serveNotices();
    await openApp();
    await screen.findByRole('button', { name: /菇菇練等/ });
    socket();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    state.party = idle({ revision: 2 });
    const notice = idleNotice(id, 'WARNED');
    notices.state.items = [notice];
    notify(notice);
    expect(notices.list).toHaveBeenCalledOnce();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    await asked();
  });

  it('裝置的時間比後端快很多時仍會跳出', async () => {
    serveMember();
    serveParty(idle());
    serveNotices(idleNotice(id, 'FINAL_WARNED', 8 * 60));
    await openApp();
    expect((await asked()).getByRole('timer').textContent).toBe('房間即將關閉。');
  });

  it('還沒登入時不讀取通知', async () => {
    const { list } = serveNotices();
    await openApp();
    await screen.findByRole('button', { name: /菇菇練等/ });
    await screen.findByRole('button', { name: '登入' });
    expect(list).not.toHaveBeenCalled();
  });

  it('讀不到身分時不讀取通知', async () => {
    const { list } = serveNotices();
    server.use(http.get(base + '/me', () => problem(403, 'ACCESS_FORBIDDEN')));
    await openApp();
    await screen.findByRole('button', { name: /菇菇練等/ });
    await screen.findByRole('button', { name: '確認身分' });
    expect(list).not.toHaveBeenCalled();
  });

  it.each<[string, () => Party | Response]>([
    ['已恢復公開', () => idle({ status: 'RECRUITING', hidden_reason: null })],
    ['由房主隱藏', () => idle({ hidden_reason: 'MANUAL' })],
    ['已關閉', () => idle({ status: 'CLOSED', hidden_reason: null })],
    ['看不到', () => problem(404, 'PARTY_NOT_FOUND')],
  ])('提醒之後房間%s時不跳出', async (_, now) => {
    serveMember();
    const { read } = serveParty(idle());
    read.mockImplementation(() => {
      const reply = now();
      return reply instanceof Response ? reply : HttpResponse.json(reply);
    });
    serveNotices(idleNotice(id, 'WARNED', 1));
    const { client } = await openApp();
    await waitFor(() => {
      expect(read).toHaveBeenCalled();
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('最後提醒', () => {
  it('倒數到關閉的時間，時間到了仍可確認', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.parse('2026-12-25T13:00:00Z') });
    serveMember();
    const { confirm } = serveParty(idle());
    serveNotices(idleNotice(id, 'FINAL_WARNED', 1));
    await openApp();
    const prompt = await asked();
    expect(prompt.getByRole('timer').textContent).toMatch(/^房間將在 0(4:00|3:5\d) 後關閉。$/);
    expect(prompt.queryByText(/暫時隱藏/)).toBeNull();
    await advance(60_000);
    expect(prompt.getByRole('timer').textContent).toMatch(/^房間將在 0(3:00|2:5\d) 後關閉。$/);
    await advance(180_000);
    expect(prompt.getByRole('timer').textContent).toBe('房間即將關閉。');
    press('我還在');
    await closed();
    expect(confirm).toHaveBeenCalledOnce();
  });

  it('裝置的時間較慢時，倒數不超過 5 分鐘', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.parse('2026-12-25T13:00:00Z') });
    serveMember();
    serveParty(idle());
    serveNotices(idleNotice(id, 'FINAL_WARNED', -10));
    await openApp();
    expect((await asked()).getByRole('timer').textContent).toBe('房間將在 05:00 後關閉。');
  });

  it('第一次提醒還開著時換成最後提醒', async () => {
    serveMember();
    serveParty(idle());
    const first = idleNotice(id, 'WARNED', 55);
    const notices = serveNotices(first);
    await openApp();
    await asked();
    socket();
    const last = idleNotice(id, 'FINAL_WARNED');
    notices.state.items = [last, first];
    notify(last);
    expect((await screen.findByRole('timer')).textContent).toMatch(/^房間將在 0/);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

describe('稍後', () => {
  it.each([
    [
      '稍後',
      () => {
        press('稍後');
      },
    ],
    [
      '右上角的關閉',
      () => {
        press('關閉');
      },
    ],
    [
      'Esc',
      () => {
        fireEvent(
          screen.getByRole('dialog', { name: TITLE }),
          new Event('cancel', { cancelable: true }),
        );
      },
    ],
  ])('按%s後同一次提醒不再跳出，最後提醒仍會再跳', async (_, dismiss) => {
    serveMember();
    const { confirm } = serveParty(idle());
    const first = idleNotice(id, 'WARNED', 55);
    const notices = serveNotices(first);
    const { client } = await openApp();
    await asked();
    socket();
    dismiss();
    await closed();
    notify(first);
    await waitFor(() => {
      expect(notices.list).toHaveBeenCalledTimes(2);
      expect(client.isFetching()).toBe(0);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    const last = idleNotice(id, 'FINAL_WARNED');
    notices.state.items = [last, first];
    notify(last);
    await asked();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('重新整理後提醒仍有效時再次跳出', async () => {
    serveMember();
    serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    const { unmount } = await openApp();
    await asked();
    press('稍後');
    await closed();
    unmount();
    await openApp();
    await asked();
  });

  it('疊在開著的視窗上，關閉後原本的視窗還在，背景仍不能捲動', async () => {
    serveMember();
    const { state } = serveParty(idle({ status: 'RECRUITING', hidden_reason: null }));
    const notices = serveNotices();
    server.use(
      http.get(base + '/catalog/raid-targets', () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
    );
    await openApp();
    fireEvent.click(await screen.findByRole('button', { name: '篩選' }));
    fireEvent.change(dialog('篩選房間').getByLabelText('等級'), { target: { value: '120' } });
    socket();
    state.party = idle({ revision: 2 });
    const notice = idleNotice(id, 'WARNED');
    notices.state.items = [notice];
    notify(notice);
    await asked();
    press('稍後');
    await closed();
    expect(dialog('篩選房間').getByLabelText<HTMLInputElement>('等級').value).toBe('120');
    expect(document.documentElement.classList.contains('modal-open')).toBe(true);
    fireEvent.click(dialog('篩選房間').getByRole('button', { name: '取消' }));
    expect(document.documentElement.classList.contains('modal-open')).toBe(false);
  });
});

describe('不必再確認', () => {
  it.each([
    ['其他隊員已確認', 'party.status_changed', { status: 'RECRUITING', hidden_reason: null }],
    ['有人操作房間', 'party.updated', { status: 'RECRUITING', hidden_reason: null }],
    ['房間已關閉', 'party.closed', { status: 'CLOSED', hidden_reason: null }],
  ] as const)('%s時自動關閉', async (_, event, change) => {
    serveMember();
    const { confirm, state } = serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    await asked();
    socket();
    expect(FakeSocket.last.rooms('subscribe')).toContain('party:' + id);
    state.party = idle({ ...change, revision: 2 });
    emit(event, { party_id: id, revision: 2 });
    await closed();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('已經看不到房間時自動關閉', async () => {
    serveMember();
    const { read } = serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    await asked();
    socket();
    read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
    emit('party.member_left', { party_id: id, revision: 2 });
    await closed();
  });

  it('訂閱成功前就有人確認時自動關閉', async () => {
    serveMember();
    const { state } = serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    await asked();
    state.party = idle({ status: 'RECRUITING', hidden_reason: null, revision: 2 });
    socket();
    const sent = FakeSocket.last.sent.find(({ room }) => room === 'party:' + id);
    act(() => {
      FakeSocket.last.receive({ op: 'ack', ref: sent?.ref });
    });
    await closed();
  });

  it.each([
    ['提醒已失效', 404, 'PARTY_IDLE_ACTION_EXPIRED'],
    ['已不是快速隊伍的房主', 403, 'ACCESS_FORBIDDEN'],
  ] as const)('確認時%s，直接關閉，不說明失敗', async (_, status, code) => {
    serveMember();
    const { confirm } = serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    await asked();
    confirm.mockImplementationOnce(() => problem(status, code));
    press('我還在');
    await closed();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(confirm).toHaveBeenCalledOnce();
  });

  it('換成別的帳號後關閉', async () => {
    serveMember();
    serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    await asked();
    serveNotices();
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    act(notifySessionChanged);
    await closed();
  });
});

describe('確認失敗', () => {
  it.each([
    ['WARNED', '連線失敗，請重試。'],
    ['FINAL_WARNED', '連線失敗，請在倒數結束前重試。'],
  ] as const)('%s 連線失敗時說明，按重試沿用冪等鍵', async (stage, text) => {
    serveMember();
    const { confirm } = serveParty(idle());
    serveNotices(idleNotice(id, stage, 1));
    await openApp();
    const prompt = await asked();
    confirm.mockImplementationOnce(() => HttpResponse.error());
    press('我還在');
    expect((await prompt.findByRole('alert')).textContent).toBe(text);
    expect(prompt.queryByRole('button', { name: '我還在' })).toBeNull();
    press('重試');
    await closed();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm.mock.calls[1]).toEqual(confirm.mock.calls[0]);
  });

  it('送出期間不能重複按或關閉', async () => {
    serveMember();
    const { confirm } = serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    const prompt = await asked();
    const gate = pendingResponse();
    confirm.mockImplementationOnce(() => gate.promise);
    press('我還在');
    await prompt.findByRole('button', { name: '處理中…' });
    for (const name of ['處理中…', '稍後', '關閉'])
      expect(prompt.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    gate.resolve(problem(500, 'SYSTEM_INTERNAL_ERROR'));
    expect((await prompt.findByRole('alert')).textContent).toBe('伺服器發生錯誤，請稍後再試');
    expect(prompt.getByRole<HTMLButtonElement>('button', { name: '重試' }).disabled).toBe(false);
  });

  it('操作太頻繁時倒數，期間不能再送出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveMember();
    const { confirm } = serveParty(idle());
    serveNotices(idleNotice(id, 'WARNED', 1));
    await openApp();
    const prompt = await asked();
    confirm.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    press('我還在');
    const wait = await prompt.findByRole<HTMLButtonElement>('button', { name: '30 秒後可重試' });
    expect(wait.disabled).toBe(true);
    await advance(30_000);
    press('重試');
    await closed();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});

it('有兩間房時一次確認一間，先處理快要關閉的', async () => {
  serveMember();
  const other = party(3, { ...hiding, title: '炎魔兩場', viewer: as({ is_member: true }).viewer });
  const near = serveParty(other);
  const far = serveParty(idle());
  serveNotices(idleNotice(id, 'WARNED', 1), idleNotice(other.id, 'FINAL_WARNED', 2));
  await openApp();
  await waitFor(() => {
    expect(dialog(TITLE).getByText('炎魔兩場')).toBeTruthy();
  });
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  press('我還在');
  await waitFor(() => {
    expect(dialog(TITLE).getByText('菇菇練等，歡迎新手')).toBeTruthy();
  });
  expect(near.confirm).toHaveBeenCalledOnce();
  expect(far.confirm).not.toHaveBeenCalled();
  press('稍後');
  await closed();
});

it('快速隊伍的隊員沒有收到提醒，看到隱藏中的房間時不跳出', async () => {
  serveMember();
  serveParty(idle({ kind: 'QUICK' }));
  serveNotices();
  await openApp(path);
  await shown('隊伍房間');
  expect(screen.getByText('閒置')).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button('離開隊伍')).toBeTruthy();
});
