import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  base,
  created,
  guest,
  limited,
  otherAccount,
  otherCharacter,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import {
  jobs,
  party,
  room,
  seated,
  serveParty,
  slot,
  slotId,
  vacancy,
} from '../features/party/fixtures';
import { advance, button, dialog, openApp, readLikeSafari, setWidth } from '../mocks/app';
import { FakeSocket } from '../mocks/fake-socket';
import { publicRooms, server } from '../mocks/server';
import { notifySessionChanged } from '../shared/api';

const title = '菇菇練等，歡迎新手';
const KEY = /^[0-9a-f-]{36}$/;
const { hoshino, aoi, amane } = roles;
const path = '/parties/' + party(2).id;

beforeEach(() => {
  // jsdom 沒有排版。給定捲動容器的高度，虛擬捲動才會算出可見的房間。
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get(base + '/me', () => HttpResponse.json(guest)),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [{ id: 0, name: '初心者' }, ...jobs], next_cursor: null }),
    ),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  setWidth(1024);
});

type Room = ReturnType<typeof room>;

/** 大廳只列出這一間房，與 party(2) 是同一間。 */
function serveRoom(overrides: Partial<Room> = {}, vacancies = [vacancy(5), vacancy(6)]) {
  const state = { rooms: [room(2, title, { type: 'TRAINING', ...overrides }, vacancies)] };
  server.use(publicRooms(() => HttpResponse.json({ items: state.rooms, next_cursor: null })));
  return state;
}

function preview() {
  return within(screen.getByRole('region', { name: '隊伍詳情' }));
}

/** 開啟大廳並顯示唯一一間房的預覽。 */
async function openPreview(url = '/') {
  const app = await openApp(url);
  fireEvent.pointerEnter(await screen.findByRole('button', { name: new RegExp(title) }), {
    pointerType: 'mouse',
  });
  return app;
}

function enter() {
  fireEvent.click(preview().getByRole('button', { name: '進入房間' }));
}

async function arrived(router: Awaited<ReturnType<typeof openApp>>['router']) {
  await waitFor(() => {
    expect(router.state.location.pathname).toBe(path);
  });
}

describe('進入房間', () => {
  it('未登入時先建立訪客，完成後接著進房', async () => {
    let signedIn = false;
    server.use(
      http.get(base + '/me', () =>
        signedIn ? HttpResponse.json(guest) : problem(401, 'ACCESS_SESSION_REQUIRED'),
      ),
      http.post(base + '/guest-sessions', () => {
        signedIn = true;
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    serveRoom();
    const { visit } = serveParty(party(2));
    const { router } = await openPreview();
    expect(preview().queryByRole('button', { name: /加入/ })).toBeNull();
    enter();
    fireEvent.click(await screen.findByRole('button', { name: /訪客登入/ }));
    fireEvent.change(await screen.findByLabelText('角色名稱'), { target: { value: '雨音' } });
    await within(screen.getByRole('dialog')).findByRole('option', { name: '初心者' });
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('職業'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('等級'), { target: { value: '1' } });
    await waitFor(() => {
      expect(button('建立角色').disabled).toBe(false);
    });
    expect(visit).not.toHaveBeenCalled();
    fireEvent.click(button('建立角色'));
    await arrived(router);
    expect(visit.mock.calls).toEqual([[{ character_id: guest.character.id }, expect.any(String)]]);
  });

  it('以目前角色進房一次，回到大廳後保留篩選', async () => {
    serveRoom();
    const { visit } = serveParty(party(2));
    const { router } = await openPreview('/?type=TRAINING');
    enter();
    await arrived(router);
    expect(visit.mock.calls).toEqual([
      [{ character_id: guest.character.id }, expect.stringMatching(KEY)],
    ]);
    expect(await screen.findByRole('heading', { name: '隊伍房間' })).toBeTruthy();
    act(() => {
      router.history.back();
    });
    expect(await screen.findByRole('button', { name: new RegExp(title) })).toBeTruthy();
    expect(router.state.location.search).toEqual({ type: 'TRAINING' });
  });

  it.each([
    ['已入隊', { is_member: true }],
    ['看房中', { is_visitor: true }],
    ['待審核', { has_pending_application: true }],
  ])('%s時直接回到房間，不重新進房', async (_, viewer) => {
    serveRoom({ requires_password: true });
    const initial = party(2, { requires_password: true });
    const { visit } = serveParty(
      { ...initial, viewer: { ...initial.viewer, ...viewer } },
      { password: '1234' },
    );
    const { router } = await openPreview();
    enter();
    await arrived(router);
    expect(visit).not.toHaveBeenCalled();
  });

  it('手機從預覽進房後，返回時回到列表而不是預覽', async () => {
    setWidth(390);
    serveRoom();
    serveParty(party(2));
    const { router } = await openApp('/?type=TRAINING');
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(title) }));
    await screen.findByRole('region', { name: '隊伍詳情' });
    enter();
    await arrived(router);
    act(() => {
      router.history.back();
    });
    expect(await screen.findByRole('button', { name: new RegExp(title) })).toBeTruthy();
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
    expect(router.state.location.search).toEqual({ type: 'TRAINING' });
  });

  /** 手機開啟預覽並按下進入房間，停在送出中。 */
  async function sendOnMobile() {
    setWidth(390);
    const lobby = serveRoom();
    lobby.rooms.push(room(3, '天空組隊'));
    const { visit } = serveParty(party(2));
    const gate = pendingResponse();
    visit.mockImplementationOnce(() => gate.promise);
    const { router } = await openApp('/?type=TRAINING');
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(title) }));
    await screen.findByRole('region', { name: '隊伍詳情' });
    enter();
    await waitFor(() => {
      expect(visit).toHaveBeenCalledTimes(1);
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
    });
    return {
      router,
      finish: () => {
        gate.resolve(new HttpResponse(null, { status: 204 }));
      },
    };
  }

  it('手機送出期間返回列表，進房後仍能回到大廳', async () => {
    const { router, finish } = await sendOnMobile();
    finish();
    await arrived(router);
    fireEvent.click(await screen.findByRole('button', { name: '回到大廳' }));
    expect(await screen.findByRole('button', { name: new RegExp(title) })).toBeTruthy();
    expect(router.state.location.search).toEqual({ type: 'TRAINING' });
  });

  it('手機送出期間改看其他房間時不能再送出，進房後返回列表', async () => {
    const { router, finish } = await sendOnMobile();
    fireEvent.click(screen.getByRole('button', { name: /天空組隊/ }));
    await screen.findByRole('region', { name: '隊伍詳情' });
    expect(preview().getByRole<HTMLButtonElement>('button', { name: '進入房間' }).disabled).toBe(
      true,
    );
    finish();
    await arrived(router);
    act(() => {
      router.history.back();
    });
    expect(await screen.findByRole('button', { name: new RegExp(title) })).toBeTruthy();
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
  });

  it('送出期間已離開大廳時不再換頁', async () => {
    const { router, finish } = await sendOnMobile();
    serveParty(party(3));
    await act(() => router.navigate({ to: '/parties/$partyId', params: { partyId: party(3).id } }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    finish();
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(router.state.location.pathname).toBe('/parties/' + party(3).id);
  });

  it('讀取房間期間已離開大廳時，不再送出進房', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    const { read, visit } = serveParty(party(2));
    const gate = pendingResponse();
    read.mockImplementationOnce(() => gate.promise);
    const { router } = await openPreview();
    enter();
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(1);
    });
    serveParty(party(3));
    await act(() => router.navigate({ to: '/parties/$partyId', params: { partyId: party(3).id } }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    gate.resolve(HttpResponse.json(party(2)));
    await advance(1000);
    expect(visit).not.toHaveBeenCalled();
  });

  it('送出期間移到其他房間卡時保留預覽，也不能快速加入', async () => {
    const lobby = serveRoom();
    lobby.rooms.push(room(3, '天空組隊'));
    const { visit } = serveParty(party(2));
    const gate = pendingResponse();
    visit.mockImplementationOnce(() => gate.promise);
    const { router } = await openPreview();
    enter();
    await preview().findByRole('button', { name: '處理中…' });
    fireEvent.pointerEnter(screen.getByRole('button', { name: /天空組隊/ }), {
      pointerType: 'mouse',
    });
    expect(preview().getByRole('heading', { name: title })).toBeTruthy();
    expect(button('快速加入').disabled).toBe(true);
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await arrived(router);
  });

  it('房間剛關閉時留在大廳說明原因', async () => {
    const lobby = serveRoom();
    const { read, visit } = serveParty(party(2));
    read.mockImplementation(() => {
      lobby.rooms = [];
      return problem(404, 'PARTY_NOT_FOUND');
    });
    const { router } = await openPreview();
    enter();
    expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
    expect(await screen.findByText('目前沒有房間')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(visit).not.toHaveBeenCalled();
  });

  it('被移出三次時在預覽說明原因，游標離開後仍保留說明', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    const { visit } = serveParty(party(2));
    visit.mockImplementation(() => problem(403, 'PARTY_KICK_LIMIT_REACHED'));
    await openPreview();
    enter();
    fireEvent.pointerLeave(screen.getByRole('region', { name: '隊伍詳情' }));
    await advance(1000);
    expect(preview().getByRole('alert').textContent).toBe('你已多次被移出這間房，無法再進入。');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
  });

  it('沒收到進房結果時說明原因，重按沿用同一把冪等鍵', async () => {
    serveRoom();
    const { visit } = serveParty(party(2));
    visit.mockImplementationOnce(() => HttpResponse.error());
    const { router } = await openPreview();
    enter();
    expect(await preview().findByRole('alert')).toBeTruthy();
    enter();
    await arrived(router);
    expect(visit.mock.calls).toHaveLength(2);
    expect(visit.mock.calls[1]?.[1]).toBe(visit.mock.calls[0]?.[1]);
  });

  it('會員沒有目前角色時請他先選擇', async () => {
    serveMember({ current: null });
    serveRoom();
    const { visit } = serveParty(party(2));
    await openPreview();
    await screen.findByRole('button', { name: /MAPLE7|會員/ });
    enter();
    expect((await preview().findByRole('alert')).textContent).toBe('請先從帳號選單選擇目前角色。');
    expect(visit).not.toHaveBeenCalled();
  });

  it('沒有目前角色的隊員仍可回到自己的房間', async () => {
    serveMember({ current: null });
    serveRoom();
    const initial = party(2, {}, [slot(5, { member: seated(aoi) })]);
    const { visit } = serveParty({ ...initial, viewer: { ...initial.viewer, is_member: true } });
    const { router } = await openPreview();
    await screen.findByRole('button', { name: /MAPLE7|會員/ });
    enter();
    await arrived(router);
    expect(visit).not.toHaveBeenCalled();
  });

  it('操作太頻繁時倒數，期間不能再進房或加入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    const { visit } = serveParty(party(2));
    visit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    const { router } = await openPreview();
    enter();
    const waiting = await preview().findByRole<HTMLButtonElement>('button', {
      name: '30 秒後可重試',
    });
    expect(waiting.disabled).toBe(true);
    expect(preview().getByRole('alert').textContent).toBe('操作太頻繁，請稍後再試');
    expect(
      preview().getByRole<HTMLButtonElement>('button', { name: '加入隊伍，第 5 席' }).disabled,
    ).toBe(true);
    await advance(30_000);
    enter();
    await arrived(router);
  });

  it('進房前讀取房間被限流時也倒數，期間不能再進房', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    const { read, visit } = serveParty(party(2));
    read.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    const { router } = await openPreview();
    enter();
    const waiting = await preview().findByRole<HTMLButtonElement>('button', {
      name: '30 秒後可重試',
    });
    expect(waiting.disabled).toBe(true);
    expect(visit).not.toHaveBeenCalled();
    expect(button('建立房間').disabled).toBe(false);
    expect(button('快速加入').disabled).toBe(false);
    await advance(30_000);
    enter();
    await arrived(router);
  });

  it('進房被限流時快速加入也倒數並停用，建立房間同時停用', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    const { visit } = serveParty(party(2));
    visit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openPreview();
    enter();
    await preview().findByRole('alert');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '快速加入' })).toBeNull();
    });
    const waiting = screen.getAllByRole<HTMLButtonElement>('button', { name: '30 秒後可重試' });
    expect(waiting.map(({ disabled }) => disabled)).toEqual([true, true]);
    expect(button('建立房間').disabled).toBe(true);
    await advance(30_000);
    expect(button('建立房間').disabled).toBe(false);
  });

  it('進房期間按鈕停用，離線時也不能送出', async () => {
    serveRoom();
    const { visit } = serveParty(party(2));
    const gate = pendingResponse();
    visit.mockImplementationOnce(() => gate.promise);
    const { router } = await openPreview();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(preview().getByRole<HTMLButtonElement>('button', { name: '進入房間' }).disabled).toBe(
      true,
    );
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    enter();
    const sending = await preview().findByRole<HTMLButtonElement>('button', { name: '處理中…' });
    expect(sending.disabled).toBe(true);
    await waitFor(() => {
      expect(visit).toHaveBeenCalledTimes(1);
    });
    gate.resolve(new HttpResponse(null, { status: 204 }));
    await arrived(router);
  });
});

describe('密碼房', () => {
  const locked = { requires_password: true };

  async function ask(password = '1234') {
    serveRoom(locked);
    const api = serveParty(party(2, locked), { password });
    const app = await openPreview();
    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    return { ...api, ...app };
  }

  function type(value: string) {
    fireEvent.change(dialog('請輸入房間密碼').getByLabelText('房間密碼'), { target: { value } });
  }

  function confirm() {
    return dialog('請輸入房間密碼').getByRole<HTMLButtonElement>('button', { name: /確認|秒後/ });
  }

  it('輸入正確的密碼後進房，沒有輸入前不送出', async () => {
    const { visit, router } = await ask();
    const input = dialog('請輸入房間密碼').getByLabelText<HTMLInputElement>('房間密碼');
    expect(input.type).toBe('password');
    expect(confirm().disabled).toBe(true);
    expect(visit).not.toHaveBeenCalled();
    type('1234');
    fireEvent.click(confirm());
    await arrived(router);
    expect(visit.mock.calls).toEqual([
      [{ character_id: guest.character.id, password: '1234' }, expect.stringMatching(KEY)],
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('密碼不留在快取、網址與瀏覽紀錄', async () => {
    const { visit, router, client } = await ask('maple-1234');
    type('maple-1234');
    fireEvent.click(confirm());
    await arrived(router);
    expect(visit.mock.calls[0]?.[0].password).toBe('maple-1234');
    const kept = [client.getMutationCache().getAll(), client.getQueryCache().getAll()].map(
      (items) => items.map(({ state, options }) => [state, options]),
    );
    expect(JSON.stringify([kept, router.state.location, history.state])).not.toContain(
      'maple-1234',
    );
    for (const storage of [sessionStorage, localStorage])
      expect(JSON.stringify(Object.entries(storage))).not.toContain('maple-1234');
  });

  it('手機的預覽蓋住主畫面時，密碼視窗仍可操作', async () => {
    setWidth(390);
    serveRoom(locked);
    serveParty(party(2, locked), { password: '1234' });
    await openApp();
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(title) }));
    await screen.findByRole('region', { name: '隊伍詳情' });
    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    expect(screen.getByRole('dialog', { name: '請輸入房間密碼' }).closest('[inert]')).toBeNull();
  });

  it('密碼錯誤時留在視窗，改過密碼才能再送', async () => {
    const { visit, router } = await ask();
    type('9999');
    fireEvent.click(confirm());
    expect((await dialog('請輸入房間密碼').findByRole('alert')).textContent).toBe(
      '密碼錯誤，請再試一次。',
    );
    expect(confirm().disabled).toBe(true);
    expect(router.state.location.pathname).toBe('/');
    type('1234');
    expect(dialog('請輸入房間密碼').queryByRole('alert')).toBeNull();
    fireEvent.click(confirm());
    await arrived(router);
    expect(visit).toHaveBeenCalledTimes(2);
    expect(visit.mock.calls[1]?.[1]).not.toBe(visit.mock.calls[0]?.[1]);
  });

  it('超過 20 字時說明原因且不能送出', async () => {
    await ask();
    type('a'.repeat(21));
    expect(dialog('請輸入房間密碼').getByRole('alert').textContent).toBe('密碼最多 20 字');
    expect(confirm().disabled).toBe(true);
    type('a'.repeat(20));
    expect(confirm().disabled).toBe(false);
  });

  it('嘗試太多次時倒數，期間不能送出', async () => {
    const { visit } = await ask();
    visit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 600));
    type('9999');
    fireEvent.click(confirm());
    expect((await dialog('請輸入房間密碼').findByRole('alert')).textContent).toBe(
      '操作太頻繁，請稍後再試',
    );
    expect(confirm().textContent).toBe('600 秒後可重試');
    expect(confirm().disabled).toBe(true);
    type('1234');
    expect(confirm().disabled).toBe(true);
  });

  it('密碼被限流後取消，其他操作可用，重開視窗仍倒數', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { visit, router } = await ask();
    visit.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 60));
    type('9999');
    fireEvent.click(confirm());
    await dialog('請輸入房間密碼').findByRole('alert');
    fireEvent.click(dialog('請輸入房間密碼').getByRole('button', { name: '取消' }));
    const join = await preview().findByRole<HTMLButtonElement>('button', {
      name: '加入隊伍，第 5 席',
    });
    expect(join.disabled).toBe(false);
    expect(preview().getByRole<HTMLButtonElement>('button', { name: '進入房間' }).disabled).toBe(
      false,
    );
    expect(button('快速加入').disabled).toBe(false);

    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    expect(confirm().textContent).toMatch(/^(60|5\d) 秒後可重試$/);
    type('1234');
    expect(confirm().disabled).toBe(true);
    await advance(60_000);
    expect(confirm().textContent).toBe('確認');
    fireEvent.click(confirm());
    await arrived(router);
    expect(visit).toHaveBeenCalledTimes(2);
  });

  it('取消後留在預覽，不送出', async () => {
    const { visit } = await ask();
    fireEvent.click(dialog('請輸入房間密碼').getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(preview().queryByRole('alert')).toBeNull();
    expect(visit).not.toHaveBeenCalled();
  });
});

describe('換帳號', () => {
  const other = {
    ...otherAccount,
    character: { ...guest.character, id: otherCharacter.character.id },
  };

  /** /me 依序回傳目前設定的身分，null 代表未登入。 */
  function serveIdentity() {
    const identity: { me: typeof guest | null } = { me: guest };
    server.use(
      http.get(base + '/me', () =>
        identity.me ? HttpResponse.json(identity.me) : problem(401, 'ACCESS_SESSION_REQUIRED'),
      ),
    );
    return identity;
  }

  function changed() {
    act(() => {
      notifySessionChanged();
    });
  }

  function passwordDialog() {
    return screen.queryByRole('dialog', { name: '請輸入房間密碼' });
  }

  function submitPassword() {
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
  }

  function enterButton() {
    return preview().getByRole<HTMLButtonElement>('button', { name: '進入房間' });
  }

  async function lockedRoom() {
    const identity = serveIdentity();
    serveRoom({ requires_password: true });
    const api = serveParty(party(2, { requires_password: true }), { password: '1234' });
    const app = await openPreview();
    return { ...api, ...app, identity };
  }

  it('關閉前一個帳號的密碼視窗，重新操作時送出新帳號的角色', async () => {
    const { identity, visit, router } = await lockedRoom();
    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    identity.me = other;
    changed();
    await waitFor(() => {
      expect(passwordDialog()).toBeNull();
      expect(enterButton().disabled).toBe(false);
    });
    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await arrived(router);
    expect(visit.mock.calls.at(-1)?.[0]).toEqual({
      character_id: otherCharacter.character.id,
      password: '1234',
    });
  });

  it('關閉前一個帳號的選角視窗', async () => {
    const strong = { ...amane, level: 180 };
    const api = serveMember({ items: [hoshino, aoi, strong] });
    serveRoom({}, [vacancy(6, [112, 312], 130)]);
    serveParty(party(2, {}, [slot(6, { job_class_ids: [112, 312], min_level: 130 })]));
    await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 6 席' }));
    await screen.findByRole('dialog', { name: '選擇角色' });
    api.state.me = {
      ...api.state.me,
      account: { ...api.state.me.account, id: otherAccount.account.id },
    };
    changed();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '選擇角色' })).toBeNull();
    });
  });

  it('登出後以同一個帳號登入，不恢復原本的密碼視窗', async () => {
    const { identity, visit } = await lockedRoom();
    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    identity.me = null;
    changed();
    await screen.findByRole('button', { name: '登入' });
    identity.me = guest;
    changed();
    await screen.findByRole('button', { name: /雨音/ });
    expect(passwordDialog()).toBeNull();
    expect(enterButton().disabled).toBe(false);
    expect(visit).not.toHaveBeenCalled();
  });

  it('輸入密碼後的選角視窗，登出再以同一個帳號登入時不恢復，加入時重新要求密碼', async () => {
    const strong = { ...amane, level: 180 };
    const api = serveMember({ items: [hoshino, aoi, strong] });
    serveRoom({ requires_password: true }, [vacancy(6, [112, 312], 130)]);
    const { join, read } = serveParty(
      party(2, { requires_password: true }, [
        slot(6, { job_class_ids: [112, 312], min_level: 130 }),
      ]),
      { password: '1234' },
    );
    await openPreview();
    const joinSix = () => preview().findByRole('button', { name: '加入隊伍，第 6 席' });
    fireEvent.click(await joinSix());
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await screen.findByRole('dialog', { name: '選擇角色' });
    api.state.signedIn = false;
    changed();
    await screen.findByRole('button', { name: '登入' });
    api.state.signedIn = true;
    changed();
    const again = await joinSix();
    expect(screen.queryByRole('dialog', { name: '選擇角色' })).toBeNull();
    // 驗證失效後，加入必須重新輸入密碼。
    read.mockImplementationOnce(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    fireEvent.click(again);
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    expect(screen.getByLabelText<HTMLInputElement>('房間密碼').value).toBe('');
    expect(join).not.toHaveBeenCalled();
  });

  it('登出後以同一個帳號登入，不再顯示先前的失敗原因', async () => {
    const identity = serveIdentity();
    serveRoom();
    serveParty(party(2)).visit.mockImplementationOnce(() =>
      problem(403, 'PARTY_KICK_LIMIT_REACHED'),
    );
    await openPreview();
    enter();
    await preview().findByRole('alert');
    identity.me = null;
    changed();
    await screen.findByRole('button', { name: '登入' });
    identity.me = guest;
    changed();
    await screen.findByRole('button', { name: /雨音/ });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('送出密碼時登入已失效，關閉密碼視窗', async () => {
    const { identity, visit } = await lockedRoom();
    enter();
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    visit.mockImplementationOnce(() => {
      identity.me = null;
      return problem(401, 'ACCESS_SESSION_REQUIRED');
    });
    submitPassword();
    await waitFor(() => {
      expect(passwordDialog()).toBeNull();
    });
  });

  it('不顯示前一個帳號的失敗原因', async () => {
    const identity = serveIdentity();
    serveRoom();
    serveParty(party(2)).visit.mockImplementationOnce(() =>
      problem(403, 'PARTY_KICK_LIMIT_REACHED'),
    );
    await openPreview();
    enter();
    await preview().findByRole('alert');
    identity.me = other;
    changed();
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('前一個帳號的讀取之後要求密碼時，不開啟密碼視窗', async () => {
    const { identity, read } = await lockedRoom();
    const gate = pendingResponse();
    read.mockImplementationOnce(() => gate.promise);
    enter();
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(1);
    });
    identity.me = other;
    changed();
    await screen.findByRole('button', { name: new RegExp(title) });
    gate.resolve(problem(403, 'PARTY_PASSWORD_REQUIRED'));
    await waitFor(() => {
      expect(enterButton().disabled).toBe(false);
    });
    expect(passwordDialog()).toBeNull();
  });

  describe('等待結果期間身分變動', () => {
    const conditions = { job_class_ids: [112, 312], min_level: 130 };
    const strong = { ...amane, level: 180 };

    /** 在其他分頁登出，再以同一個帳號登入。 */
    async function signInAgain(identity: { me: typeof guest | null }) {
      const me = identity.me;
      identity.me = null;
      changed();
      await screen.findByRole('button', { name: '登入' });
      identity.me = me;
      changed();
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: '登入' })).toBeNull();
      });
    }

    it.each([
      ['多個角色符合時不選角', [hoshino, aoi, strong]],
      ['一個角色符合時不直接加入', [hoshino, aoi]],
    ])('送出密碼後以同一個帳號重新登入，%s', async (_, items) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const api = serveMember({ items });
      serveRoom({ requires_password: true }, [vacancy(6, [112, 312], 130)]);
      const { visit, join, read, state } = serveParty(
        party(2, { requires_password: true }, [slot(6, conditions)]),
        { password: '1234' },
      );
      const { router } = await openPreview();
      const joinSix = () =>
        preview().findByRole<HTMLButtonElement>('button', { name: '加入隊伍，第 6 席' });
      fireEvent.click(await joinSix());
      await screen.findByRole('dialog', { name: '請輸入房間密碼' });
      const gate = pendingResponse();
      visit.mockImplementationOnce(() => gate.promise);
      submitPassword();
      await waitFor(() => {
        expect(visit).toHaveBeenCalledTimes(1);
      });
      api.state.signedIn = false;
      changed();
      await screen.findByRole('button', { name: '登入' });
      api.state.signedIn = true;
      changed();
      expect((await joinSix()).disabled).toBe(false);

      read.mockImplementation(() => HttpResponse.json(state.party));
      gate.resolve(new HttpResponse(null, { status: 204 }));
      await advance(1000);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(join).not.toHaveBeenCalled();
      expect(router.state.location.pathname).toBe('/');
    });

    it('讀取房間期間以同一個帳號重新登入，之後不要求密碼也不進房', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { identity, read, visit } = await lockedRoom();
      const gate = pendingResponse();
      read.mockImplementationOnce(() => gate.promise);
      enter();
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(1);
      });
      await signInAgain(identity);
      expect(enterButton().disabled).toBe(false);
      gate.resolve(problem(403, 'PARTY_PASSWORD_REQUIRED'));
      await advance(1000);
      expect(passwordDialog()).toBeNull();
      expect(visit).not.toHaveBeenCalled();
    });

    it('讀取房間失敗而等待重試時換帳號，不再重試', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { identity, read } = await lockedRoom();
      read.mockImplementation(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
      enter();
      await waitFor(() => {
        expect(read).toHaveBeenCalledTimes(1);
      });
      identity.me = other;
      changed();
      await waitFor(() => {
        expect(enterButton().disabled).toBe(false);
      });
      const before = read.mock.calls.length;
      await advance(30_000);
      expect(read).toHaveBeenCalledTimes(before);
    });

    describe('進房送出後離開大廳，重讀房間時換帳號', () => {
      const detail = (account: string) => ['party', 'detail', party(2).id, account];

      /** 停在登入頁，這時沒有任何畫面使用房間資料。 */
      async function leaveLobby(reread: () => Response | Promise<Response>) {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const identity = serveIdentity();
        serveRoom();
        const { read, visit, state } = serveParty(party(2));
        const gate = pendingResponse();
        visit.mockImplementationOnce(() => gate.promise);
        const { client, router } = await openPreview();
        enter();
        await waitFor(() => {
          expect(visit).toHaveBeenCalledTimes(1);
        });
        await act(() => router.navigate({ to: '/auth/login' }));
        read.mockClear();
        read.mockImplementation(reread);
        gate.resolve(new HttpResponse(null, { status: 204 }));
        await waitFor(() => {
          expect(read).toHaveBeenCalledTimes(1);
        });
        identity.me = other;
        changed();
        async function switched(me = other) {
          await waitFor(() => {
            expect(client.getQueryData(['identity', 'me'])).toEqual(me);
          });
        }
        return { client, router, identity, read, state, switched };
      }

      it('不再重試', async () => {
        const { read, switched } = await leaveLobby(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
        await switched();
        const before = read.mock.calls.length;
        await advance(30_000);
        expect(read).toHaveBeenCalledTimes(before);
      });

      it.each([
        ['換人後', true],
        ['收到換人通知但還沒重讀身分時', false],
      ])('%s才到的內容不存到前一個帳號', async (_, settled) => {
        const gate = pendingResponse();
        const { client, state, switched } = await leaveLobby(() => gate.promise);
        if (settled) await switched();
        else expect(client.getQueryData(['identity', 'me'])).toEqual(guest);
        const initial = client.getQueryData(detail(guest.account.id));
        gate.resolve(
          HttpResponse.json({ ...state.party, viewer: { ...state.party.viewer, is_member: true } }),
        );
        await advance(50);
        expect(client.getQueryData(detail(guest.account.id))).toEqual(initial);
        await advance(1000);
        expect(client.getQueryData(detail(guest.account.id))).toEqual(initial);
        expect(JSON.stringify(initial)).toContain('"is_member":false');
      });

      it.each([
        [403, 'PARTY_PASSWORD_REQUIRED'],
        [404, 'PARTY_NOT_FOUND'],
      ] as const)('換人後才到的 %i 不影響原本的帳號', async (status, code) => {
        const gate = pendingResponse();
        const { router, identity, read, switched } = await leaveLobby(() => gate.promise);
        await switched();
        gate.resolve(problem(status, code));
        await advance(1000);
        // 換回原本的帳號開啟房間，重讀完成前先顯示自己讀過的內容。
        read.mockImplementation(() => pendingResponse().promise);
        identity.me = guest;
        changed();
        await switched(guest);
        await act(() =>
          router.navigate({ to: '/parties/$partyId', params: { partyId: party(2).id } }),
        );
        await advance(100);
        expect(router.state.location.pathname).toBe(path);
        expect(screen.getByRole('heading', { name: '隊伍詳情' })).toBeTruthy();
        expect(screen.getByText('狐狸拿鐵')).toBeTruthy();
      });
    });

    it('進房失敗的結果晚到時不顯示原因', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const identity = serveIdentity();
      serveRoom();
      const gate = pendingResponse();
      serveParty(party(2)).visit.mockImplementationOnce(() => gate.promise);
      await openPreview();
      enter();
      await preview().findByRole('button', { name: '處理中…' });
      await advance(1000);
      await signInAgain(identity);
      gate.resolve(problem(403, 'PARTY_KICK_LIMIT_REACHED'));
      await advance(1000);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('換成別的帳號後可以立即操作，先前的進房結果不換頁，也不替前一個帳號重讀房間', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const identity = serveIdentity();
      serveRoom();
      const { read, visit } = serveParty(party(2));
      const gate = pendingResponse();
      visit.mockImplementationOnce(() => gate.promise);
      const { router } = await openPreview();
      enter();
      await waitFor(() => {
        expect(visit).toHaveBeenCalledTimes(1);
      });
      identity.me = other;
      changed();
      await waitFor(() => {
        expect(enterButton().disabled).toBe(false);
      });
      const before = read.mock.calls.length;
      gate.resolve(new HttpResponse(null, { status: 204 }));
      await advance(1000);
      expect(router.state.location.pathname).toBe('/');
      expect(read).toHaveBeenCalledTimes(before);
      enter();
      await arrived(router);
      expect(visit.mock.calls.at(-1)?.[0]).toEqual({ character_id: otherCharacter.character.id });
    });

    it('新的操作進行中，先前的結果不影響它的送出狀態與冪等鍵', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const identity = serveIdentity();
      serveRoom();
      serveParty(party(2));
      const gates = [pendingResponse(), pendingResponse()];
      const joined = () => HttpResponse.json({ party_id: party(2).id, slot_id: slotId(5) });
      const keys: (string | null)[] = [];
      server.use(
        http.post(base + '/parties/quick-join', ({ request }) => {
          keys.push(request.headers.get('Idempotency-Key'));
          return gates[keys.length - 1]?.promise ?? joined();
        }),
      );
      const { client, router } = await openPreview();
      fireEvent.click(button('快速加入'));
      await waitFor(() => {
        expect(keys).toHaveLength(1);
      });
      identity.me = other;
      changed();
      // 新的身分讀到之前按鈕就會出現，這時按下會先核對身分。
      await waitFor(() => {
        expect(client.getQueryData(['identity', 'me'])).toEqual(other);
      });
      fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
      await waitFor(() => {
        expect(keys).toHaveLength(2);
      });
      gates[0]?.resolve(joined());
      await advance(1000);
      expect(router.state.location.pathname).toBe('/');
      expect(screen.queryByRole('button', { name: '快速加入' })).toBeNull();

      gates[1]?.resolve(HttpResponse.error());
      fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
      await arrived(router);
      expect(keys[1]).not.toBe(keys[0]);
      expect(keys[2]).toBe(keys[1]);
    });

    it('快速加入的結果晚到時不換頁，期間可以再操作', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const identity = serveIdentity();
      serveRoom();
      serveParty(party(2));
      const gate = pendingResponse();
      const post = vi.fn(() => gate.promise);
      server.use(http.post(base + '/parties/quick-join', post));
      const { router } = await openPreview();
      fireEvent.click(button('快速加入'));
      await waitFor(() => {
        expect(post).toHaveBeenCalledTimes(1);
      });
      await signInAgain(identity);
      expect(button('快速加入').disabled).toBe(false);
      gate.resolve(HttpResponse.json({ party_id: party(2).id, slot_id: slotId(5) }));
      await advance(1000);
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('未登入時進密碼房，建立訪客後要求密碼', async () => {
    const identity = serveIdentity();
    identity.me = null;
    server.use(
      http.post(base + '/guest-sessions', () => {
        identity.me = guest;
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    serveRoom({ requires_password: true });
    const { visit } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    const { router } = await openPreview();
    enter();
    fireEvent.click(await screen.findByRole('button', { name: /訪客登入/ }));
    fireEvent.change(await screen.findByLabelText('角色名稱'), { target: { value: '雨音' } });
    await within(screen.getByRole('dialog')).findByRole('option', { name: '初心者' });
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('職業'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('等級'), { target: { value: '1' } });
    await waitFor(() => {
      expect(button('建立角色').disabled).toBe(false);
    });
    fireEvent.click(button('建立角色'));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    submitPassword();
    await arrived(router);
    expect(visit.mock.calls.at(-1)?.[0]).toEqual({
      character_id: guest.character.id,
      password: '1234',
    });
  });
});

describe('沒有目前角色的密碼房', () => {
  it('直接說明要先選擇目前角色，不要求密碼也不送出進房', async () => {
    serveMember({ current: null });
    serveRoom({ requires_password: true });
    const { visit } = serveParty(party(2, { requires_password: true }), { password: '1234' });
    await openPreview();
    await screen.findByRole('button', { name: /MAPLE7|會員/ });
    enter();
    expect((await preview().findByRole('alert')).textContent).toBe('請先從帳號選單選擇目前角色。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(visit).not.toHaveBeenCalled();
  });
});

describe('從預覽加入', () => {
  it('預覽背景身分重驗失敗時收起本人可加入的席位，保留公開條件與進房入口', async () => {
    serveMember();
    serveRoom({}, [vacancy(5, [232], 140)]);
    const { client } = await openPreview();
    const queryKey = ['identity', 'me'];
    await preview().findByRole('button', { name: /第 5 席/ });
    server.use(http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED')));
    await act(() => client.invalidateQueries({ queryKey }));
    await waitFor(() => {
      expect(preview().getByText(/主教 Lv\.140/)).toBeTruthy();
      expect(preview().queryByRole('button', { name: /第 5 席/ })).toBeNull();
      expect(preview().getByRole('button', { name: '進入房間' })).toBeTruthy();
    });
    serveMember();
    await act(() => client.invalidateQueries({ queryKey }));
    expect(await preview().findByRole('button', { name: /第 5 席/ })).toBeTruthy();
  });

  it('列出每個空位的條件，只有角色符合時才顯示加入按鈕', async () => {
    serveMember();
    serveRoom({}, [vacancy(4), vacancy(5, [232], 140), vacancy(6, [312], 130)]);
    await openPreview();
    await preview().findByRole('button', { name: /第 5 席/ });
    const seats = preview()
      .getAllByRole('listitem')
      .slice(1)
      .map((item) => item.textContent);
    expect(seats).toEqual([
      '空位職業與等級不限加入隊伍',
      '空位主教 Lv.140+加入隊伍',
      '空位箭神 Lv.130+',
    ]);
    expect(preview().queryByText(/還缺|位置要求/)).toBeNull();
  });

  it('按下後讀取房間取得席位，以符合的角色加入並進房', async () => {
    serveMember();
    serveRoom({}, [vacancy(5, [112], 170), vacancy(6)]);
    const { join, visit } = serveParty(
      party(2, {}, [slot(5, { job_class_ids: [112], min_level: 170 }), slot(6)]),
      { characters: [hoshino, aoi] },
    );
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    await arrived(router);
    // 目前角色星野凜不符合，改用唯一符合的青嵐。
    expect(join.mock.calls).toEqual([
      [{ character_id: aoi.id, slot_id: slotId(5) }, expect.stringMatching(KEY)],
    ]);
    expect(visit).not.toHaveBeenCalled();
  });

  it('需審核的房間送出申請，指定想要的席位', async () => {
    serveMember();
    serveRoom({ requires_approval: true });
    const { apply, join } = serveParty(party(2, { requires_approval: true }), {
      characters: [hoshino],
    });
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入申請，第 6 席' }));
    await arrived(router);
    expect(apply.mock.calls).toEqual([
      [{ character_id: hoshino.id, preferred_slot_id: slotId(6) }, expect.stringMatching(KEY)],
    ]);
    expect(join).not.toHaveBeenCalled();
  });

  it.each(['單一分身', '多個分身'])('預覽的首次詳情已關房，%s皆不選角或入席', async (mode) => {
    serveMember({ items: mode === '單一分身' ? [hoshino, aoi] : [hoshino, aoi, amane] });
    const own = { ...hoshino, player_code: null };
    serveRoom({ leader: own }, [vacancy(6)]);
    const original = party(2, { status: 'CLOSED' }, [
      slot(1, { member: seated(own, { role: 'LEADER' }) }),
      slot(6),
    ]);
    const { editSlot, join, apply } = serveParty({
      ...original,
      viewer: { ...original.viewer, is_member: true, is_manager: true },
    });
    await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 6 席' }));
    await preview().findByText('這間房已關閉。');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(editSlot).not.toHaveBeenCalled();
    expect(join).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('預覽替分身選角時重讀已關閉，不保留舊選角視窗', async () => {
    serveMember({ items: [hoshino, aoi, amane] });
    const own = { ...hoshino, player_code: null };
    serveRoom({ leader: own }, [vacancy(6)]);
    const original = party(2, {}, [slot(1, { member: seated(own, { role: 'LEADER' }) }), slot(6)]);
    const { state, editSlot, join, apply } = serveParty({
      ...original,
      viewer: { ...original.viewer, is_member: true, is_manager: true },
    });
    const { client } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 6 席' }));
    await screen.findByRole('dialog', { name: '選擇角色' });
    state.party = { ...state.party, status: 'CLOSED' };
    await act(() =>
      client.refetchQueries({ queryKey: ['party', 'detail', original.id], type: 'all' }),
    );
    expect(screen.queryByRole('dialog', { name: '選擇角色' })).toBeNull();
    expect(editSlot).not.toHaveBeenCalled();
    expect(join).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('自己的審核房以其他角色直接加入，不用申請也不受條件限制', async () => {
    serveMember();
    const own = { ...hoshino, player_code: null };
    serveRoom({ requires_approval: true, leader: own }, [vacancy(6, [312], 190)]);
    const { apply, join, editSlot } = serveParty(
      {
        ...party(2, { requires_approval: true }),
        viewer: {
          is_member: true,
          is_manager: true,
          is_visitor: false,
          has_pending_application: false,
        },
        slots: [
          slot(1, { member: seated(own, { role: 'LEADER' }) }),
          slot(6, { job_class_ids: [312], min_level: 190 }),
        ],
      },
      { characters: [hoshino, aoi] },
    );
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 6 席' }));
    await arrived(router);
    expect(editSlot.mock.calls).toEqual([
      [slotId(6), { character_id: aoi.id }, expect.stringMatching(KEY)],
    ]);
    expect(apply).not.toHaveBeenCalled();
    expect(join).not.toHaveBeenCalled();
  });

  it('自己的房間沒有其他角色可以加入時不顯示加入按鈕', async () => {
    serveMember({ items: [hoshino] });
    serveRoom({ leader: { ...hoshino, player_code: null } }, [vacancy(6)]);
    await openPreview();
    expect(await preview().findByText('職業與等級不限')).toBeTruthy();
    expect(preview().queryByRole('button', { name: /加入/ })).toBeNull();
  });

  it('自己的角色都已在隊時，空位不顯示加入按鈕', async () => {
    serveMember();
    const vacancies = [vacancy(6)];
    const members = [hoshino, aoi].map(({ name, level, job_class_id, player_code }, index) => ({
      slot_order: index + 1,
      name,
      level,
      job_class_id,
      player_code,
      is_leader: index === 0,
    }));
    const state = serveRoom({}, vacancies);
    state.rooms.push(
      room(3, '自己的房間', {
        leader: hoshino,
        preview: { members, vacancies, vacancy_count: 1 },
      }),
    );
    await openPreview();
    // 其他人的房間顯示按鈕時，本人的角色已經讀到。
    await preview().findByRole('button', { name: '加入隊伍，第 6 席' });
    fireEvent.pointerEnter(screen.getByRole('button', { name: /自己的房間/ }), {
      pointerType: 'mouse',
    });
    await preview().findByRole('heading', { name: '自己的房間' });
    expect(preview().getByText('職業與等級不限')).toBeTruthy();
    expect(preview().queryByRole('button', { name: /加入/ })).toBeNull();
  });

  it('送出申請時已有角色在其他即時隊伍，留在大廳說明原因', async () => {
    serveMember();
    serveRoom({ requires_approval: true });
    const { apply } = serveParty(party(2, { requires_approval: true }), { characters: [hoshino] });
    apply.mockImplementationOnce(() =>
      HttpResponse.json({ id: 'a', status: 'CANCELLED' }, { status: 201 }),
    );
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入申請，第 6 席' }));
    expect((await preview().findByRole('alert')).textContent).toBe(
      '你已有角色在其他即時隊伍，請先離開那支隊伍。',
    );
    expect(router.state.location.pathname).toBe('/');
  });

  it('目前角色不符合而有多個角色符合時，選擇後才加入', async () => {
    const strong = { ...amane, level: 180 };
    serveMember({ items: [hoshino, aoi, strong] });
    serveRoom({}, [vacancy(6, [112, 312], 130)]);
    const { join } = serveParty(
      party(2, {}, [slot(6, { job_class_ids: [112, 312], min_level: 130 })]),
      { characters: [hoshino, aoi, strong] },
    );
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 6 席' }));
    await screen.findByRole('dialog', { name: '選擇角色' });
    const choices = dialog('選擇角色').getAllByRole<HTMLInputElement>('radio');
    expect(choices).toHaveLength(2);
    expect(choices[0]?.checked).toBe(true);
    expect(join).not.toHaveBeenCalled();
    fireEvent.click(dialog('選擇角色').getByRole('radio', { name: /雨音/ }));
    fireEvent.click(dialog('選擇角色').getByRole('button', { name: '加入隊伍' }));
    await arrived(router);
    expect(join.mock.calls[0]?.[0]).toEqual({ character_id: strong.id, slot_id: slotId(6) });
  });

  it('密碼房輸入一次密碼就能加入', async () => {
    serveMember();
    serveRoom({ requires_password: true });
    const { visit, join } = serveParty(party(2, { requires_password: true }), {
      characters: [hoshino],
      password: '1234',
    });
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await arrived(router);
    expect(visit.mock.calls[0]?.[0]).toEqual({ character_id: hoshino.id, password: '1234' });
    expect(join.mock.calls).toEqual([
      [
        { character_id: hoshino.id, slot_id: slotId(5), password: '1234' },
        expect.stringMatching(KEY),
      ],
    ]);
  });

  it('後端已完成密碼驗證時直接加入，不再要求密碼', async () => {
    serveMember();
    serveRoom({ requires_password: true });
    const initial = party(2, { requires_password: true });
    const { visit, join } = serveParty(
      { ...initial, viewer: { ...initial.viewer, is_visitor: true } },
      { characters: [hoshino], password: '1234' },
    );
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    await arrived(router);
    expect(join.mock.calls.map(([body]) => body)).toEqual([
      { character_id: hoshino.id, slot_id: slotId(5) },
    ]);
    expect(visit).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('沒有目前角色時，以啟用中的角色驗證密碼', async () => {
    serveMember({ items: [{ ...hoshino, is_active: false }, aoi], current: null });
    serveRoom({ requires_password: true });
    const { visit, join } = serveParty(party(2, { requires_password: true }), {
      characters: [aoi],
      password: '1234',
    });
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await arrived(router);
    expect(visit.mock.calls[0]?.[0].character_id).toBe(aoi.id);
    expect(join.mock.calls[0]?.[0].character_id).toBe(aoi.id);
  });

  it('有密碼又需審核時，申請會帶上剛輸入的密碼', async () => {
    serveMember();
    const both = { requires_password: true, requires_approval: true };
    serveRoom(both);
    const { apply } = serveParty(party(2, both), { characters: [hoshino], password: '1234' });
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入申請，第 5 席' }));
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await arrived(router);
    expect(apply.mock.calls.map(([body]) => body)).toEqual([
      { character_id: hoshino.id, preferred_slot_id: slotId(5), password: '1234' },
    ]);
  });

  it('席位剛被佔用時留在大廳說明，不改加入其他席位', async () => {
    serveMember();
    serveRoom();
    const taken = slot(5, {
      member: seated({ ...hoshino, id: '01a23ecd-1111-7000-8000-000000000009', name: '晴天' }),
    });
    const { join } = serveParty(party(2, {}, [taken, slot(6)]), { characters: [hoshino] });
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    expect((await preview().findByRole('alert')).textContent).toBe(
      '這個空位剛有變動，請重新選擇。',
    );
    expect(join).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });

  it('已在其他即時隊伍時說明原因', async () => {
    serveMember();
    serveRoom();
    const { join } = serveParty(party(2), { characters: [hoshino] });
    join.mockImplementationOnce(() => problem(409, 'PARTY_ACTIVITY_CONFLICT'));
    await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    expect((await preview().findByRole('alert')).textContent).toBe(
      '你已有角色在其他即時隊伍，請先離開那支隊伍。',
    );
  });
});

describe('快速加入', () => {
  function serveQuick() {
    const post = vi.fn<(body: unknown, key: string | null) => Response>(() =>
      HttpResponse.json({ party_id: party(2).id, slot_id: slotId(5) }),
    );
    server.use(
      http.post(base + '/parties/quick-join', async ({ request }) =>
        post(await request.json(), request.headers.get('Idempotency-Key')),
      ),
    );
    return post;
  }

  it.each(['離頁', '其他房間撤銷'])(
    '快速加入等待核對時%s，依原操作是否還有效才送出',
    async (event) => {
      serveRoom();
      const post = serveQuick();
      post.mockImplementation(() => problem(409, 'PARTY_NO_COMPATIBLE_SLOT'));
      const { router, client } = await openApp('/');
      const join = await screen.findByRole('button', { name: '快速加入' });
      act(() => {
        FakeSocket.last.accept();
      });
      const gate = pendingResponse();
      const check = vi.fn(async () => (await gate.promise).clone());
      server.use(http.get(base + '/me', check));
      fireEvent.click(join);
      await waitFor(() => {
        expect(check).toHaveBeenCalled();
      });
      expect(post).not.toHaveBeenCalled();
      if (event === '離頁') {
        serveParty(party(2));
        await act(() =>
          router.navigate({ to: '/parties/$partyId', params: { partyId: party(2).id } }),
        );
      } else
        act(() => {
          FakeSocket.last.emit(
            'subscription.revoked',
            { room: 'party:' + party(2).id },
            'account:1',
          );
        });
      gate.resolve(HttpResponse.json(guest));
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      expect(post).toHaveBeenCalledTimes(event === '離頁' ? 0 : 1);
    },
  );

  it('快速加入斷線後再核對失敗，恢復同帳號仍保留原鍵', async () => {
    serveRoom();
    const post = serveQuick();
    post.mockImplementation(() => HttpResponse.error());
    const { client } = await openApp('/');
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    await waitFor(() => {
      expect(post).toHaveBeenCalledOnce();
      expect(client.isMutating()).toBe(0);
    });
    const check = vi
      .fn<() => Response>(() => HttpResponse.json(guest))
      .mockImplementationOnce(() => HttpResponse.error());
    server.use(http.get(base + '/me', () => check()));
    fireEvent.click(button('快速加入'));
    await waitFor(() => {
      expect(check).toHaveBeenCalled();
      expect(client.isMutating()).toBe(0);
    });
    expect(post).toHaveBeenCalledOnce();
    await act(() => client.refetchQueries({ queryKey: ['identity', 'me'] }));
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(2);
    });
    expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  });

  it('快速加入等待跨分頁鎖時，原帳號與角色已升級為會員也不沿用訪客操作', async () => {
    serveRoom();
    const post = serveQuick();
    const { client } = await openApp('/');
    const join = await screen.findByRole('button', { name: '快速加入' });
    const upgraded = { ...guest, account: { ...guest.account, kind: 'MEMBER' } };
    server.use(
      http.get(base + '/me/characters', () => HttpResponse.json({ items: [], next_cursor: null })),
    );
    server.use(http.get(base + '/me', () => HttpResponse.json(upgraded)));
    const request = navigator.locks.request.bind(navigator.locks);
    const lock = vi
      .spyOn(navigator.locks, 'request')
      .mockImplementationOnce((name, options, run) => {
        void client.invalidateQueries({ queryKey: ['identity', 'me'] });
        return request(name, options, run);
      });
    fireEvent.click(join);
    await waitFor(() => {
      expect(lock).toHaveBeenCalledTimes(2);
      expect(client.isMutating()).toBe(0);
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('快速加入碰到其他分頁持鎖時不排隊，也不送出', async () => {
    serveRoom();
    const post = serveQuick();
    await openApp('/');
    const join = await screen.findByRole('button', { name: '快速加入' });
    vi.spyOn(navigator.locks, 'request').mockImplementationOnce((_name, _options, run) =>
      Promise.resolve(run(null)),
    );
    fireEvent.click(join);
    await screen.findByText('其他分頁正在處理操作，請稍後再試。');
    expect(post).not.toHaveBeenCalled();
  });

  it.each(['換人', '換角', '角色消失', '核對失敗', '登出'])(
    '快速加入送出前才發現%s，不代替目前身分入隊',
    async (change) => {
      serveRoom();
      const post = serveQuick();
      const { router, client } = await openApp('/');
      const join = await screen.findByRole('button', { name: '快速加入' });
      const check = vi.fn(() => {
        if (change === '核對失敗') return HttpResponse.error();
        if (change === '登出') return problem(401, 'ACCESS_SESSION_REQUIRED');
        return HttpResponse.json(
          change === '換人'
            ? otherAccount
            : change === '換角'
              ? otherCharacter
              : { ...guest, character: null },
        );
      });
      server.use(http.get(base + '/me', () => check()));
      fireEvent.click(join);
      await waitFor(() => {
        expect(check.mock.calls.length + post.mock.calls.length).toBeGreaterThan(0);
        expect(client.isMutating()).toBe(0);
      });
      expect(post).not.toHaveBeenCalled();
      expect(check).toHaveBeenCalled();
      expect(router.state.location.pathname).toBe('/');
      if (change === '換角' || change === '角色消失')
        expect(await screen.findByText(/目前角色已變更/)).toBeTruthy();
    },
  );

  it('依套用中的條件加入，成功後進房', async () => {
    serveRoom();
    const initial = party(2, {}, [
      slot(5, { member: seated({ ...guest.character, player_code: null }) }),
    ]);
    serveParty({ ...initial, viewer: { ...initial.viewer, is_member: true } });
    const post = serveQuick();
    const { router } = await openApp('/?type=TRAINING&level=156&time_scope=now');
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    await arrived(router);
    expect(post.mock.calls).toEqual([
      [{ type: 'TRAINING', level: 156, time_scope: 'now' }, expect.stringMatching(KEY)],
    ]);
    expect(await screen.findByText('已入隊')).toBeTruthy();
  });

  it('剛讀過同一間房再快速加入，進房後顯示已入隊', async () => {
    serveMember();
    serveRoom();
    const { join, state } = serveParty(party(2), { characters: [hoshino] });
    join.mockImplementationOnce(() => problem(409, 'PARTY_SLOT_CLOSED'));
    serveQuick().mockImplementationOnce(() => {
      const joined = party(2, { revision: 2 }, [slot(5), slot(6, { member: seated(hoshino) })]);
      state.party = { ...joined, viewer: { ...joined.viewer, is_member: true } };
      return HttpResponse.json({ party_id: joined.id, slot_id: slotId(6) });
    });
    const { router } = await openPreview();
    fireEvent.click(await preview().findByRole('button', { name: '加入隊伍，第 5 席' }));
    await preview().findByRole('alert');
    fireEvent.click(button('快速加入'));
    await arrived(router);
    expect(await screen.findByText('已入隊')).toBeTruthy();
  });

  it.each([
    ['PARTY_ACTIVITY_CONFLICT', '你已有角色在其他即時隊伍，請先離開那支隊伍。'],
    ['IDENTITY_CURRENT_CHARACTER_REQUIRED', '請先從帳號選單選擇目前角色。'],
  ] as const)('%s 時留在大廳說明原因，不自動重送', async (code, text) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    const post = serveQuick();
    post.mockImplementation(() => problem(409, code));
    const { router } = await openApp('/?type=TRAINING');
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    expect(await screen.findByText(text)).toBeTruthy();
    await advance(6000);
    expect(post).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.location.search).toEqual({ type: 'TRAINING' });
  });

  it('預覽與快速加入接連失敗時，只顯示最近一次的原因', async () => {
    serveMember();
    serveRoom();
    const { join } = serveParty(party(2), { characters: [hoshino] });
    join.mockImplementation(() => problem(409, 'PARTY_SLOT_CLOSED'));
    serveQuick().mockImplementation(() => problem(409, 'PARTY_NO_COMPATIBLE_SLOT'));
    const { client } = await openPreview();
    const seat = await preview().findByRole('button', { name: '加入隊伍，第 5 席' });
    fireEvent.click(seat);
    await preview().findByRole('alert');
    fireEvent.click(button('快速加入'));
    expect(await screen.findByText('目前沒有符合條件的開放房')).toBeTruthy();
    expect(preview().queryByRole('alert')).toBeNull();
    fireEvent.click(seat);
    await preview().findByRole('alert');
    expect(screen.queryByText('目前沒有符合條件的開放房')).toBeNull();
    await waitFor(() => {
      expect(client.isFetching({ queryKey: ['party', 'detail'] })).toBe(0);
    });
  });

  it.each(['/', '/?type=BOSS'])('列表沒有房間時不顯示（%s）', async (url) => {
    serveRoom().rooms = [];
    await openApp(url);
    expect(await screen.findByText('目前沒有房間')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '快速加入' })).toBeNull();
  });

  it('送出期間不能同時從預覽進房或加入', async () => {
    serveRoom();
    const gate = pendingResponse();
    server.use(http.post(base + '/parties/quick-join', () => gate.promise));
    await openPreview();
    const join = await preview().findByRole<HTMLButtonElement>('button', {
      name: '加入隊伍，第 5 席',
    });
    expect(join.disabled).toBe(false);
    fireEvent.click(button('快速加入'));
    await waitFor(() => {
      expect(join.disabled).toBe(true);
    });
    expect(preview().getByRole<HTMLButtonElement>('button', { name: '進入房間' }).disabled).toBe(
      true,
    );
    gate.resolve(problem(409, 'PARTY_NO_COMPATIBLE_SLOT'));
    await waitFor(() => {
      expect(join.disabled).toBe(false);
    });
  });

  it('沒有符合的房間時留在大廳提示，幾秒後消失', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    serveQuick().mockImplementationOnce(() => problem(409, 'PARTY_NO_COMPATIBLE_SLOT'));
    const { router } = await openApp();
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    const notice = await screen.findByText('目前沒有符合條件的開放房');
    expect(notice.closest('[aria-live="polite"]')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    await advance(6000);
    expect(screen.queryByText('目前沒有符合條件的開放房')).toBeNull();
  });

  it('快速加入失敗的提示不因改看其他房間或收起預覽而消失', async () => {
    serveRoom().rooms.push(room(3, '天空組隊'));
    serveParty(party(2));
    serveQuick().mockImplementationOnce(() => problem(409, 'PARTY_NO_COMPATIBLE_SLOT'));
    await openPreview();
    fireEvent.click(button('快速加入'));
    await screen.findByText('目前沒有符合條件的開放房');
    fireEvent.pointerEnter(screen.getByRole('button', { name: /天空組隊/ }), {
      pointerType: 'mouse',
    });
    expect(preview().getByRole('heading', { name: '天空組隊' })).toBeTruthy();
    expect(screen.getByText('目前沒有符合條件的開放房')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
    expect(screen.getByText('目前沒有符合條件的開放房')).toBeTruthy();
  });

  it.each(['中斷', '不完整', '在 Safari 不完整', '空白', '缺少席位編號'])(
    '快速加入成功本文%s，重按沿用原鍵進房',
    async (body) => {
      serveRoom();
      const joined = party(2);
      serveParty({ ...joined, viewer: { ...joined.viewer, is_member: true } });
      const post = serveQuick();
      post.mockImplementationOnce(() => {
        if (body === '中斷')
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.error(new TypeError('連線中斷'));
              },
            }),
          );
        if (body === '缺少席位編號') return HttpResponse.json({ party_id: party(2).id });
        if (body === '在 Safari 不完整') {
          readLikeSafari();
          // 有 Content-Length 時才會以 json() 讀取。
          return new Response('{', { headers: { 'Content-Length': '1' } });
        }
        return new Response(body === '不完整' ? '{' : null);
      });
      const { router } = await openApp('/');
      fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
      await waitFor(() => {
        expect(post).toHaveBeenCalledOnce();
        expect(button('快速加入').disabled).toBe(false);
      });
      fireEvent.click(button('快速加入'));
      await arrived(router);
      await screen.findByText('已入隊');
      expect(post).toHaveBeenCalledTimes(2);
      expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
    },
  );

  it('連線中斷後重按沿用同一把冪等鍵，換條件則換新', async () => {
    serveRoom();
    const post = serveQuick();
    post.mockImplementation(() => HttpResponse.error());
    await openApp();
    for (let count = 1; count <= 2; count++) {
      fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
      await waitFor(() => {
        expect(post).toHaveBeenCalledTimes(count);
        expect(button('快速加入').disabled).toBe(false);
      });
    }
    fireEvent.click(button('BOSS'));
    await waitFor(() => {
      expect(button('BOSS').getAttribute('aria-pressed')).toBe('true');
    });
    fireEvent.click(button('快速加入'));
    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(3);
    });
    const keys = post.mock.calls.map(([, key]) => key);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('操作太頻繁時按鈕倒數', async () => {
    serveRoom();
    serveQuick().mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openApp();
    fireEvent.click(await screen.findByRole('button', { name: '快速加入' }));
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: '30 秒後可重試' })).disabled,
    ).toBe(true);
  });

  it('快速加入被限流時預覽的進房與加入也倒數並停用', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveRoom();
    serveParty(party(2));
    serveQuick().mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openPreview();
    const join = await preview().findByRole<HTMLButtonElement>('button', {
      name: '加入隊伍，第 5 席',
    });
    fireEvent.click(button('快速加入'));
    const waiting = await preview().findByRole<HTMLButtonElement>('button', {
      name: '30 秒後可重試',
    });
    expect(waiting.disabled).toBe(true);
    expect(join.disabled).toBe(true);
  });
});

describe('以鍵盤操作預覽', () => {
  it('在房間卡按 Enter 移到預覽，按 Esc 回到房間卡且不再打開', async () => {
    serveRoom();
    await openApp();
    const card = await screen.findByRole('button', { name: new RegExp(title) });
    act(() => {
      card.focus();
    });
    const region = screen.getByRole('region', { name: '隊伍詳情' });
    // 鍵盤觸發的 click，detail 為 0。
    fireEvent.click(card, { detail: 0 });
    expect(region.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement ?? region, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
    expect(document.activeElement).toBe(card);
  });

  it('預覽仍開著時再按 Enter，焦點再次移到預覽', async () => {
    serveRoom();
    await openApp();
    const card = await screen.findByRole('button', { name: new RegExp(title) });
    for (let count = 1; count <= 2; count++) {
      act(() => {
        card.focus();
      });
      fireEvent.click(card, { detail: 0 });
      expect(
        screen.getByRole('region', { name: '隊伍詳情' }).contains(document.activeElement),
      ).toBe(true);
    }
  });

  it('按收起預覽後焦點也回到房間卡', async () => {
    serveRoom();
    await openApp();
    const card = await screen.findByRole('button', { name: new RegExp(title) });
    act(() => {
      card.focus();
    });
    fireEvent.click(card, { detail: 0 });
    fireEvent.click(preview().getByRole('button', { name: '收起預覽' }));
    expect(document.activeElement).toBe(card);
    expect(screen.queryByRole('region', { name: '隊伍詳情' })).toBeNull();
  });
});

it('看房期間房間關閉時回到大廳說明原因，保留篩選', async () => {
  serveRoom();
  const { read } = serveParty(party(2));
  const { router } = await openPreview('/?type=TRAINING');
  enter();
  await arrived(router);
  await screen.findByRole('heading', { name: '隊伍房間' });
  act(() => {
    FakeSocket.last.accept();
  });
  read.mockImplementation(() => problem(404, 'PARTY_NOT_FOUND'));
  act(() => {
    FakeSocket.last.emit(
      'party.closed',
      { party_id: party(2).id, revision: 9, close_reason: 'MANUAL' },
      'party:' + party(2).id,
    );
  });
  expect(await screen.findByText('這間房已關閉或不再公開。')).toBeTruthy();
  expect(router.state.location.pathname).toBe('/');
  expect(router.state.location.search).toEqual({ type: 'TRAINING' });
});

it('看房期間密碼改變時回到大廳要求密碼，保留篩選，重新進房後仍可返回大廳', async () => {
  serveRoom({ requires_password: true });
  const { read, state } = serveParty(party(2, { requires_password: true }), { password: '1234' });
  const { router } = await openPreview('/?type=TRAINING');
  enter();
  async function submit() {
    await screen.findByRole('dialog', { name: '請輸入房間密碼' });
    fireEvent.change(screen.getByLabelText('房間密碼'), { target: { value: '1234' } });
    fireEvent.click(button('確認'));
    await arrived(router);
    await screen.findByRole('heading', { name: '隊伍房間' });
  }
  await submit();
  act(() => {
    FakeSocket.last.accept();
  });
  const place = 'party:' + party(2).id;
  await waitFor(() => {
    expect(FakeSocket.last.rooms('subscribe')).toContain(place);
  });
  const { viewer } = party(2);
  state.party = { ...state.party, viewer };
  read.mockClear();
  act(() => {
    FakeSocket.last.emit('subscription.revoked', { room: place }, 'account:1');
  });
  expect(await screen.findByText('驗證已失效，請重新輸入密碼。')).toBeTruthy();
  expect(router.state.location.pathname).toBe('/');
  expect(router.state.location.search).toEqual({ type: 'TRAINING' });
  await submit();
  fireEvent.click(button('離開房間'));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/');
  });
  expect(router.state.location.search).toEqual({ type: 'TRAINING' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
