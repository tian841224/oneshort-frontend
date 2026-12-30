import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../contract/openapi.gen';
import { server } from '../mocks/server';
import { advance, button, openApp, setWidth } from '../mocks/app';
import { FakeSocket } from '../mocks/fake-socket';
import { base, pendingResponse, problem, roles, serveMember } from '../features/identity/fixtures';
import { jobs } from '../features/party/fixtures';
import './-community';

type Member = components['schemas']['IdentityOnlineCharacter'];

const url = base + '/stats/online-characters';

function member({ id, name, player_code, job_class_id, level }: Member): Member {
  return { id, name, player_code, job_class_id, level };
}
const hoshino = member(roles.hoshino);
const kuro = member({
  id: '01a23ecd-bbbb-7000-8000-000000000001',
  name: 'Kuro',
  player_code: 'KR173000',
  job_class_id: 412,
  level: 173,
});
/** 訪客沒有角色代碼。 */
const berry = member({
  id: '01a23ecd-bbbb-7000-8000-000000000002',
  name: '小莓果',
  player_code: null,
  job_class_id: 232,
  level: 145,
});

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    shouldAdvanceTime: true,
    now: new Date('2026-12-24T12:50:00Z'),
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // 名單只渲染看得見的列，jsdom 沒有排版，因此指定高度。
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(480);
  serveMember();
  server.use(
    http.get(base + '/stats/online', () => HttpResponse.json({ online_count: 1284 })),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [...jobs, { id: 412, name: '夜使者' }], next_cursor: null }),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  // 離線的案例結束後，查詢要恢復讀取。
  window.dispatchEvent(new Event('online'));
  vi.useRealTimers();
  setWidth(1024);
});

/** 後端依查詢條件回傳的名單，read 記錄每次讀取的條件。 */
function serveOnline(
  respond: Member[] | ((query: Record<string, string>) => Response | Promise<Response>) = [
    hoshino,
    kuro,
    berry,
  ],
) {
  const read = vi.fn<(query: Record<string, string>) => void>();
  server.use(
    http.get(url, ({ request }) => {
      const query = Object.fromEntries(new URL(request.url).searchParams);
      read(query);
      return typeof respond === 'function'
        ? respond(query)
        : HttpResponse.json({ items: respond, next_cursor: null });
    }),
  );
  return read;
}

const panel = () =>
  within(screen.getByRole('navigation', { name: '主要導覽' })).getByRole('region', {
    name: /^線上成員/,
  });
/** 每一列的文字，不含頭像。 */
function rows() {
  return within(panel())
    .queryAllByRole('listitem')
    .map((row) => {
      const copy = row.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden]').forEach((decoration) => {
        decoration.remove();
      });
      return Array.from(copy.querySelectorAll('bdi, p'), (part) => part.textContent).join('｜');
    });
}
async function open() {
  const app = await openApp('/');
  await waitFor(() => {
    expect(panel()).toBeTruthy();
  });
  act(() => {
    FakeSocket.last.accept();
  });
  return app;
}
async function listed(...expected: string[]) {
  await waitFor(() => {
    expect(rows()).toEqual(expected);
  });
}
function fill(name: string, value: string) {
  fireEvent.change(within(panel()).getByLabelText(name), { target: { value } });
}
function changed() {
  act(() => {
    FakeSocket.last.emit('system.online_characters_changed');
  });
}

describe('名單', () => {
  it('顯示在線連線數、名稱、角色代碼、等級與職業，訪客只顯示名稱', async () => {
    serveOnline();
    await open();
    await listed(
      '星野凜｜#AB123456｜Lv. 156 主教',
      'Kuro｜#KR173000｜Lv. 173 夜使者',
      '小莓果｜Lv. 145 主教',
    );
    expect(within(panel()).getByRole('heading').textContent).toBe('線上成員 1,284 位');
    // 私訊還沒開放。
    expect(within(panel()).queryByRole('button', { name: /私訊/ })).toBeNull();
  });

  it('未登入也能查看', async () => {
    server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
    serveOnline([kuro]);
    await open();
    await listed('Kuro｜#KR173000｜Lv. 173 夜使者');
  });

  it('沒有人時說明', async () => {
    serveOnline([]);
    await open();
    expect(await within(panel()).findByText('目前沒有角色在線上')).toBeTruthy();
  });

  it('往下捲動時持續讀取，下方顯示載入中，直到全部讀完', async () => {
    const gate = pendingResponse();
    const read = serveOnline(({ cursor }) =>
      cursor ? gate.promise : HttpResponse.json({ items: [hoshino, kuro], next_cursor: 'next' }),
    );
    await open();
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
    expect(within(panel()).getByText('正在載入更多成員')).toBeTruthy();
    gate.resolve(HttpResponse.json({ items: [berry], next_cursor: null }));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(within(panel()).queryByText('正在載入更多成員')).toBeNull();
    expect(read.mock.calls).toEqual([[{ limit: '100' }], [{ limit: '100', cursor: 'next' }]]);
  });

  it('手機不顯示也不讀取', async () => {
    setWidth(390);
    const read = serveOnline();
    await openApp('/');
    await screen.findByRole('heading', { name: '所有房間' });
    await advance(1000);
    expect(screen.queryByText('線上成員')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('搜尋', () => {
  it('停止輸入後才以名稱或代碼、職業與等級搜尋', async () => {
    const read = serveOnline((query) =>
      HttpResponse.json({ items: query.q ? [hoshino] : [hoshino, kuro], next_cursor: null }),
    );
    await open();
    await listed('星野凜｜#AB123456｜Lv. 156 主教', 'Kuro｜#KR173000｜Lv. 173 夜使者');
    fill('搜尋名稱或代碼', '#ab');
    fill('搜尋名稱或代碼', ' #ab123456 ');
    fill('職業', '232');
    fill('最低等級', '140');
    fill('最高等級', '160');
    await advance(400);
    await listed('星野凜｜#AB123456｜Lv. 156 主教');
    expect(read).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenLastCalledWith({
      q: '#ab123456',
      job_class_id: '232',
      min_level: '140',
      max_level: '160',
      limit: '100',
    });
  });

  it('沒有符合的成員時說明', async () => {
    serveOnline((query) => HttpResponse.json({ items: query.q ? [] : [kuro], next_cursor: null }));
    await open();
    await listed('Kuro｜#KR173000｜Lv. 173 夜使者');
    fill('搜尋名稱或代碼', '找不到');
    await advance(400);
    expect(await within(panel()).findByText('沒有符合的成員')).toBeTruthy();
  });

  it.each([
    ['160', '140', '最低等級不能高於最高等級。'],
    ['201', '', '等級請輸入 1 至 200。'],
  ])('等級「%s」至「%s」時說明並停止查詢，修正後恢復', async (min, max, message) => {
    const read = serveOnline();
    await open();
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    fill('最低等級', min);
    fill('最高等級', max);
    await advance(400);
    expect(within(panel()).getByRole('alert').textContent).toBe(message);
    expect(rows()).toEqual([]);
    expect(read).toHaveBeenCalledOnce();
    fill('最低等級', '');
    fill('最高等級', '');
    await advance(400);
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(within(panel()).queryByRole('alert')).toBeNull();
  });
});

describe('讀取失敗', () => {
  it('說明原因並可重試', async () => {
    serveOnline(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    await open();
    expect((await within(panel()).findByRole('alert')).textContent).toBe('輸入的資料格式不正確');
    serveOnline([kuro]);
    fireEvent.click(within(panel()).getByRole('button', { name: '重試' }));
    await listed('Kuro｜#KR173000｜Lv. 173 夜使者');
    expect(within(panel()).queryByRole('alert')).toBeNull();
  });

  it('離線時不能重試，恢復連線後可以', async () => {
    const read = serveOnline(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    await open();
    await within(panel()).findByRole('alert');
    const connected = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(button('重試').disabled).toBe(true);
    const before = read.mock.calls.length;
    connected.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    // 連線恢復會自動重讀。等這次讀取也失敗，再確認使用者能手動重試。
    await waitFor(() => {
      expect(read.mock.calls.length).toBeGreaterThan(before);
      expect(button('重試').disabled).toBe(false);
    });
    serveOnline([kuro]);
    fireEvent.click(button('重試'));
    await listed('Kuro｜#KR173000｜Lv. 173 夜使者');
  });

  it('限流時倒數後才能重試', async () => {
    serveOnline(() => {
      const response = problem(429, 'REQUEST_RATE_LIMITED');
      response.headers.set('Retry-After', '3');
      return response;
    });
    await open();
    await within(panel()).findByRole('alert');
    expect(button('3 秒後可重試').disabled).toBe(true);
  });

  it('職業讀取失敗時說明原因，名單照常顯示，重試後可以選擇', async () => {
    serveOnline([kuro]);
    server.use(
      http.get(base + '/catalog/job-classes', () => problem(400, 'REQUEST_VALIDATION_FAILED')),
    );
    await open();
    expect((await within(panel()).findByRole('alert')).textContent).toBe('輸入的資料格式不正確');
    expect(rows()).toHaveLength(1);
    const select = () => within(panel()).getByLabelText<HTMLSelectElement>('職業');
    expect(select().disabled).toBe(true);
    server.use(
      http.get(base + '/catalog/job-classes', () =>
        HttpResponse.json({ items: jobs, next_cursor: null }),
      ),
    );
    fireEvent.click(within(panel()).getByRole('button', { name: '重試' }));
    await waitFor(() => {
      expect(select().disabled).toBe(false);
    });
    expect(within(panel()).queryByRole('alert')).toBeNull();
  });

  it('下一頁讀取失敗時保留已讀取的成員，重試只讀下一頁', async () => {
    let failing = true;
    const read = serveOnline(({ cursor }) => {
      if (!cursor) return HttpResponse.json({ items: [hoshino, kuro], next_cursor: 'next' });
      return failing
        ? problem(400, 'REQUEST_VALIDATION_FAILED')
        : HttpResponse.json({ items: [berry], next_cursor: null });
    });
    await open();
    await within(panel()).findByRole('alert');
    expect(rows()).toHaveLength(2);
    expect(within(panel()).queryByText('正在載入更多成員')).toBeNull();
    failing = false;
    read.mockClear();
    fireEvent.click(within(panel()).getByRole('button', { name: '重試' }));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(read.mock.calls).toEqual([[{ limit: '100', cursor: 'next' }]]);
  });
});

describe('有人上下線', () => {
  it('錯開後重讀，之後的變動合併成每 30 秒一次', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const read = serveOnline([kuro]);
    await open();
    await listed('Kuro｜#KR173000｜Lv. 173 夜使者');
    await advance(6000);
    read.mockClear();
    changed();
    await advance(2000);
    expect(read).not.toHaveBeenCalled();
    await advance(500);
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(1);
    });
    changed();
    changed();
    await advance(29_000);
    expect(read).toHaveBeenCalledTimes(1);
    await advance(1000);
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
    await advance(60_000);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('分頁在背景時不重讀', async () => {
    const read = serveOnline([kuro]);
    await open();
    await listed('Kuro｜#KR173000｜Lv. 173 夜使者');
    await advance(6000);
    read.mockClear();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    changed();
    await advance(10_000);
    expect(read).not.toHaveBeenCalled();
  });
});
