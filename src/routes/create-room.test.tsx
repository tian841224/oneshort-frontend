import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../contract/openapi.gen';
import {
  base,
  created,
  guest,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../features/identity/fixtures';
import { maps, party, raidTargets, room, serveParty } from '../features/party/fixtures';
import { advance, button, dialog, openApp, readLikeSafari } from '../mocks/app';
import { publicRooms, server } from '../mocks/server';
import { notifySessionChanged } from '../shared/api';

type CreateParty = components['schemas']['PartyCreatePartyRequest'];
type Reply = Response | Promise<Response>;

const KEY = /^[0-9a-f-]{36}$/;
const { hoshino, aoi, amane, shimo } = roles;
const roomPath = '/parties/' + party(2).id;

/** 建立房間的端點。預設成功，個別測試以 mockImplementationOnce 改成失敗。 */
const create = vi.fn<(body: CreateParty, key: string | null) => Reply>();

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  create.mockReset().mockImplementation(() => HttpResponse.json(party(2), { status: 201 }));
  serveMember({ items: [hoshino, aoi, amane, shimo] });
  serveParty(party(2));
  server.use(
    http.get(base + '/catalog/raid-targets', () =>
      HttpResponse.json({ items: raidTargets, next_cursor: null }),
    ),
    http.get(base + '/catalog/maps', () => HttpResponse.json({ items: maps, next_cursor: null })),
    publicRooms(() => HttpResponse.json({ items: [], next_cursor: null })),
    http.post(base + '/parties', async ({ request }) =>
      create((await request.json()) as CreateParty, request.headers.get('Idempotency-Key')),
    ),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const basics = () => dialog('建立房間');
const seats = () => dialog('設定空位');

function press(name: string | RegExp, scope = within(document.body)) {
  fireEvent.click(scope.getByRole('button', { name }));
}

function fill(label: string, value: string, scope = basics()) {
  fireEvent.change(scope.getByLabelText(label), { target: { value } });
}

function input(label: string, scope = basics()) {
  return scope.getByLabelText<HTMLInputElement>(label);
}

/** 目前視窗的錯誤訊息。 */
function alerts() {
  return within(screen.getByRole('dialog'))
    .getAllByRole('alert')
    .map(({ textContent }) => textContent);
}

/** 後端指出哪個欄位有誤。 */
function invalid(field: string, message: string) {
  const code = 'PARTY_INVALID';
  return HttpResponse.json(
    { status: 400, code, errors: [{ field, code, message }] },
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

const createdHeaders = { status: 201, headers: { 'Content-Type': 'application/json' } };

/** 收到成功的標頭後，內容傳到一半就斷線。 */
function cutOff() {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"id":'));
      setTimeout(() => {
        controller.error(new TypeError('terminated'));
      }, 10);
    },
  });
  return new HttpResponse(body, createdHeaders);
}

/** 有 Content-Length 時才會以 json() 讀取。 */
function safariCutOff() {
  readLikeSafari();
  return new HttpResponse('{"id":', {
    status: 201,
    headers: { ...createdHeaders.headers, 'Content-Length': '6' },
  });
}

/** 登入後在大廳按「建立房間」。 */
async function openForm(url = '/') {
  const app = await openApp(url);
  await screen.findByRole('button', { name: /星野凜/ });
  press('建立房間');
  await screen.findByRole('dialog', { name: '建立房間' });
  await basics().findByRole('option', { name: '殘暴炎魔' });
  return app;
}

/** 填好第一步必填的欄位。 */
function fillBasics() {
  fill('房間名稱', '炎魔兩場');
  fill('挑戰目標', raidTargets[0]?.id ?? '');
}

async function openSeats(url?: string) {
  const app = await openForm(url);
  fillBasics();
  press('下一步', basics());
  await screen.findByRole('dialog', { name: '設定空位' });
  // 分身清單讀到後才會出現按鈕。
  await seats().findByRole('button', { name: '加入我的角色，第 2 席' });
  return app;
}

/** 每一席的文字，依席位順序，不含頭像與按鈕。 */
function rows() {
  return seats()
    .getAllByRole('listitem')
    .map((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden], button').forEach((extra) => {
        extra.remove();
      });
      return copy.textContent;
    });
}

function setCondition(order: number, values: Record<string, string>, job?: string) {
  press(`設條件，第 ${String(order)} 席`, seats());
  const scope = dialog(`設定第 ${String(order)} 席條件`);
  if (job) fill('職業', job, scope);
  for (const [label, value] of Object.entries(values)) fill(label, value, scope);
  press('儲存', scope);
}

/** 重讀本人的角色，指定的端點都連不上。 */
async function loseCharacters({ client }: Awaited<ReturnType<typeof openApp>>, paths: string[]) {
  server.use(...paths.map((path) => http.get(base + path, () => HttpResponse.error())));
  act(() => {
    void client.invalidateQueries({ queryKey: ['identity'] });
  });
  // 只看請求是否送出會太早核對，要等失敗的結果進到查詢快取。
  await waitFor(() => {
    const queries = client.getQueryCache().findAll({ queryKey: ['identity'] });
    expect(queries.some(({ state }) => state.fetchFailureCount > 0)).toBe(true);
  });
}

/** 重讀本人的角色，讀到更新後的分身。 */
async function readCharacters({ client }: Awaited<ReturnType<typeof openApp>>) {
  const readAt = Date.now();
  act(() => {
    void client.invalidateQueries({ queryKey: ['identity'] });
  });
  await waitFor(() => {
    const queries = client.getQueryCache().findAll({ queryKey: ['identity', 'characters'] });
    expect(queries.some(({ state }) => state.dataUpdatedAt >= readAt)).toBe(true);
    expect(client.isFetching({ queryKey: ['identity'] })).toBe(0);
  });
}

async function submit() {
  press('建立房間', seats());
  await waitFor(() => {
    expect(create).toHaveBeenCalled();
  });
}

describe('大廳的按鈕', () => {
  it('套用篩選後，快速加入、建立房間與篩選仍在原位', async () => {
    server.use(
      publicRooms(() => HttpResponse.json({ items: [room(3, '拉圖斯')], next_cursor: null })),
    );
    await openApp('/?level=156');
    await screen.findByRole('list', { name: '篩選條件' });
    for (const name of ['快速加入', '建立房間', '篩選', '清除']) {
      expect(await screen.findByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: '篩選房間' })).toBeNull();
  });

  it('未登入時先建立訪客，完成後接著開啟視窗，訪客只能立即出發', async () => {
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
    await openApp();
    await screen.findByText('目前沒有房間');
    press('建立房間');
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
    await screen.findByRole('dialog', { name: '建立房間' });
    const options = within(basics().getByLabelText('出發時間')).getAllByRole('option');
    expect(options.map(({ textContent }) => textContent)).toEqual(['立即出發']);
  });

  it('會員沒有目前角色時請他先選擇，不開啟視窗', async () => {
    serveMember({ current: null });
    await openApp();
    await screen.findByRole('button', { name: /MAPLE7|會員/ });
    press('建立房間');
    expect(await screen.findByText('請先從帳號選單選擇目前角色。')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('下載建房視窗', () => {
  const file = '../features/party/components/create-room';

  afterEach(() => {
    vi.doUnmock(file);
  });

  it('下載期間按鈕顯示處理中，完成後開啟視窗', async () => {
    const gate = pendingResponse();
    vi.doMock(file, async (original) => {
      await gate.promise;
      return original();
    });
    await openApp();
    await screen.findByRole('button', { name: /星野凜/ });
    press('建立房間');
    expect(await screen.findByRole('button', { name: '處理中…' })).toBeTruthy();
    gate.resolve(new Response());
    expect(await screen.findByRole('dialog', { name: '建立房間' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '處理中…' })).toBeNull();
  });

  it('下載失敗時留在大廳說明原因，可以再按一次', async () => {
    vi.doMock(file, () => {
      throw new Error('找不到檔案');
    });
    await openApp();
    await screen.findByRole('button', { name: /星野凜/ });
    press('建立房間');
    expect(await screen.findByText('無法開啟建房視窗，請重新整理頁面後再試。')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
    vi.doUnmock(file);
    press('建立房間');
    expect(await screen.findByRole('dialog', { name: '建立房間' })).toBeTruthy();
    expect(screen.queryByText('無法開啟建房視窗，請重新整理頁面後再試。')).toBeNull();
  });
});

describe('第一步', () => {
  it('沒填房名與目標時說明原因，不能進到下一步', async () => {
    await openForm();
    press('下一步', basics());
    await waitFor(() => {
      expect(alerts()).toEqual(['請輸入房間名稱。', '請選擇挑戰目標。']);
    });
    fillBasics();
    fill('遊戲頻道', '12345');
    await waitFor(() => {
      expect(alerts()).toEqual(['頻道請輸入 1 到 4 位數字。']);
    });
    fill('遊戲頻道', '12');
    fill('招募備註', '字'.repeat(501));
    await waitFor(() => {
      expect(alerts()).toEqual(['備註最多 500 字。']);
    });
    fill('招募備註', '打兩場');
    press('下一步', basics());
    expect(await screen.findByRole('dialog', { name: '設定空位' })).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it('預約時間必須晚於現在，以臺灣時間送出', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-25T13:30:00Z') });
    await openForm();
    fillBasics();
    expect(basics().queryByLabelText('預約時間')).toBeNull();
    fill('出發時間', 'SCHEDULED');
    press('下一步', basics());
    await waitFor(() => {
      expect(alerts()).toEqual(['請選擇預約時間。']);
    });
    fill('預約時間', '2026-12-25T21:30');
    await waitFor(() => {
      expect(alerts()).toEqual(['預約時間必須晚於現在。']);
    });
    fill('預約時間', '2026-12-26T21:30');
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    await submit();
    expect(create.mock.calls[0]?.[0].scheduled_at).toBe('2026-12-26T21:30:00+08:00');
  });

  it('選擇密碼時必填 1 到 20 字，密碼只出現在送出的內容', async () => {
    create.mockImplementation(() => HttpResponse.error());
    const { client } = await openForm();
    fillBasics();
    expect(basics().queryByLabelText('房間密碼')).toBeNull();
    press('密碼', basics());
    press('下一步', basics());
    await waitFor(() => {
      expect(alerts()).toEqual(['請輸入房間密碼。']);
    });
    fill('房間密碼', 'm'.repeat(21));
    await waitFor(() => {
      expect(alerts()).toEqual(['密碼最多 20 字']);
    });
    fill('房間密碼', 'maple-secret');
    expect(input('房間密碼').type).toBe('password');
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    await submit();
    await seats().findByRole('alert');
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      requires_password: true,
      requires_approval: false,
      password: 'maple-secret',
    });
    const cached = JSON.stringify([
      client
        .getMutationCache()
        .getAll()
        .map(({ state }) => state),
      client
        .getQueryCache()
        .getAll()
        .map(({ queryKey, state }) => [queryKey, state.data]),
    ]);
    expect(cached).not.toContain('maple-secret');
  });

  it('改選審核後不送出先前輸入的密碼', async () => {
    await openForm();
    fillBasics();
    press('密碼', basics());
    fill('房間密碼', 'maple');
    press('審核', basics());
    fireEvent.click(basics().getByLabelText('允許未綁定 Discord 的玩家'));
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    await submit();
    const body = create.mock.calls[0]?.[0];
    expect(body).toMatchObject({
      requires_password: false,
      requires_approval: true,
      allow_unlinked: false,
    });
    expect(body).not.toHaveProperty('password');
  });

  it('目標依房間類型列出，換類型後要重新選擇', async () => {
    await openForm();
    const names = () =>
      within(basics().getByLabelText('挑戰目標'))
        .getAllByRole('option')
        .map(({ textContent }) => textContent);
    expect(names()).toEqual(['選擇目標', '殘暴炎魔', '拉圖斯']);
    fillBasics();
    fill('房間類型', 'GROUP');
    expect(names()).toEqual(['選擇目標', '月妙組隊任務']);
    press('下一步', basics());
    await waitFor(() => {
      expect(alerts()).toEqual(['請選擇挑戰目標。']);
    });
  });

  it('目標讀取失敗時可以重試，已填的內容保留', async () => {
    server.use(
      http.get(base + '/catalog/raid-targets', () => problem(400, 'REQUEST_VALIDATION_FAILED')),
    );
    await openApp();
    await screen.findByRole('button', { name: /星野凜/ });
    press('建立房間');
    await screen.findByRole('dialog', { name: '建立房間' });
    fill('房間名稱', '炎魔兩場');
    expect(await basics().findByRole('alert')).toBeTruthy();
    server.use(
      http.get(base + '/catalog/raid-targets', () =>
        HttpResponse.json({ items: raidTargets, next_cursor: null }),
      ),
    );
    press('重新載入', basics());
    expect(await basics().findByRole('option', { name: '殘暴炎魔' })).toBeTruthy();
    expect(input('房間名稱').value).toBe('炎魔兩場');
  });
});

describe('練功的地圖', () => {
  async function openMaps() {
    await openForm();
    fill('房間名稱', '練等');
    fill('房間類型', 'TRAINING');
    fireEvent.click(await basics().findByRole('button', { name: '挑戰目標：選擇地圖' }));
    return basics().getByRole<HTMLInputElement>('combobox', { name: '搜尋地圖' });
  }
  const listed = () =>
    basics()
      .queryAllByRole('option')
      .filter((option) => option.closest('[role=listbox]'))
      .map(({ textContent }) => textContent);

  async function sentMap() {
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    await submit();
    return create.mock.calls[0]?.[0].target_map_id;
  }

  it('輸入文字後只列出符合的地圖，同名地圖標示地區', async () => {
    const search = await openMaps();
    expect(document.activeElement).toBe(search);
    expect(listed()).toEqual([
      '大菇菇楓之島',
      '冒險者修練場１楓之島',
      '第一練武場耶雷弗',
      '第一練武場隱藏地圖',
    ]);
    fireEvent.change(search, { target: { value: '第一練武' } });
    expect(listed()).toEqual(['第一練武場耶雷弗', '第一練武場隱藏地圖']);
    fireEvent.click(basics().getByRole('option', { name: /隱藏地圖/ }));
    expect(basics().getByRole('button', { name: '挑戰目標：第一練武場' })).toBe(
      document.activeElement,
    );
    expect(await sentMap()).toBe(1004);
  });

  it('不輸入文字也能從清單選擇，可用鍵盤操作', async () => {
    const search = await openMaps();
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(basics().getByRole('button', { name: '挑戰目標：冒險者修練場１' })).toBeTruthy();
    expect(await sentMap()).toBe(1002);
  });

  it('換過房間類型後要重新選擇地圖', async () => {
    await openMaps();
    fireEvent.click(basics().getByRole('option', { name: /大菇菇/ }));
    expect(basics().getByRole('button', { name: '挑戰目標：大菇菇' })).toBeTruthy();
    fill('房間類型', 'BOSS');
    fill('房間類型', 'TRAINING');
    expect(basics().getByRole('button', { name: '挑戰目標：選擇地圖' })).toBeTruthy();
  });

  it('全形與半形數字視為相同，沒有符合的地圖時說明', async () => {
    const search = await openMaps();
    fireEvent.change(search, { target: { value: '修練場1' } });
    expect(listed()).toEqual(['冒險者修練場１楓之島']);
    fireEvent.change(search, { target: { value: '不存在' } });
    expect(listed()).toEqual([]);
    expect(basics().getByText('找不到符合的地圖')).toBeTruthy();
    // 沒有可選的地圖時，Enter 不會送出表單。
    expect(fireEvent.keyDown(search, { key: 'Enter' })).toBe(false);
    expect(basics().getByRole('button', { name: '挑戰目標：選擇地圖' })).toBeTruthy();
  });

  it.each([
    ['組字中', { isComposing: true }],
    // Safari 先結束組字才送出 Enter，只能以 229 分辨。
    ['Safari 結束組字', { isComposing: false, keyCode: 229 }],
  ])('輸入法%s的 Enter 不會選取', async (_, event) => {
    const search = await openMaps();
    fireEvent.keyDown(search, { key: 'Enter', ...event });
    expect(basics().getByRole('combobox', { name: '搜尋地圖' })).toBeTruthy();
  });

  it('按 Esc 或移到其他欄位時只收起清單', async () => {
    const search = await openMaps();
    // 取消預設行為，視窗才不會一起關閉。
    expect(fireEvent.keyDown(search, { key: 'Escape' })).toBe(false);
    expect(basics().queryByRole('listbox')).toBeNull();
    const trigger = basics().getByRole('button', { name: '挑戰目標：選擇地圖' });
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    act(() => {
      input('房間名稱').focus();
    });
    expect(basics().queryByRole('listbox')).toBeNull();
  });
});

describe('第二步', () => {
  it('列出房主與空位，設定條件後顯示在該席', async () => {
    await openSeats();
    expect(rows()).toEqual([
      '01星野凜Lv. 156 主教房主',
      '02職業不限等級不限',
      '03職業不限等級不限',
      '04職業不限等級不限',
      '05職業不限等級不限',
      '06職業不限等級不限',
    ]);
    setCondition(3, { 最低等級: '140', 空位備註: '需要祈禱技能' }, '232');
    expect(rows()[2]).toBe('03主教Lv.140+');
    press('設條件，第 3 席', seats());
    const scope = dialog('設定第 3 席條件');
    expect(input('最低等級', scope).value).toBe('140');
    expect(input('空位備註', scope).value).toBe('需要祈禱技能');
    press('移除主教', scope);
    press('取消', scope);
    expect(rows()[2]).toBe('03主教Lv.140+');
  });

  it('等級下限大於上限或超出範圍時不能儲存', async () => {
    await openSeats();
    press('設條件，第 5 席', seats());
    const scope = dialog('設定第 5 席條件');
    const save = scope.getByRole<HTMLButtonElement>('button', { name: '儲存' });
    fill('最低等級', '160', scope);
    fill('最高等級', '140', scope);
    expect(alerts()).toEqual(['等級下限不可大於上限。']);
    expect(save.disabled).toBe(true);
    fill('最高等級', '201', scope);
    expect(alerts()).toEqual(['等級請輸入 1 到 200 的整數。']);
    expect(save.disabled).toBe(true);
    fill('最高等級', '160', scope);
    expect(save.disabled).toBe(false);
    fill('空位備註', '字'.repeat(501), scope);
    expect(alerts()).toEqual(['備註最多 500 字。']);
    expect(save.disabled).toBe(true);
  });

  it('批次設定預設選取全部空位，只套用到選取的席位', async () => {
    await openSeats();
    press('批次設定', seats());
    const scope = dialog('批次設定條件');
    const group = within(scope.getByRole('group', { name: '套用席位' }));
    const chosen = () =>
      group
        .getAllByRole('button')
        .filter((item) => item.getAttribute('aria-pressed') === 'true')
        .map(({ textContent }) => textContent);
    expect(chosen()).toEqual(['02', '03', '04', '05', '06']);
    press('02', group);
    press('05', group);
    fill('職業', '112', scope);
    fill('職業', '312', scope);
    fill('最高等級', '130', scope);
    press('套用', scope);
    expect(rows().slice(1)).toEqual([
      '02職業不限等級不限',
      '03英雄或箭神Lv.130 以下',
      '04英雄或箭神Lv.130 以下',
      '05職業不限等級不限',
      '06英雄或箭神Lv.130 以下',
    ]);
  });

  it('沒有選取席位時不能套用批次設定', async () => {
    await openSeats();
    press('批次設定', seats());
    const scope = dialog('批次設定條件');
    for (const order of ['02', '03', '04', '05', '06']) press(order, scope);
    expect(scope.getByRole<HTMLButtonElement>('button', { name: '套用' }).disabled).toBe(true);
  });

  it('多個分身時選擇要入席的角色，剩一個時直接入席，停用的角色不列出', async () => {
    await openSeats();
    press('加入我的角色，第 2 席', seats());
    const scope = dialog('加入我的角色');
    expect(scope.getByText('要讓哪個角色加入第 2 席？')).toBeTruthy();
    expect(scope.getAllByRole('radio')).toHaveLength(2);
    fireEvent.click(scope.getByRole('radio', { name: /雨音/ }));
    press('確認加入', scope);
    expect(rows()[1]).toBe('02雨音Lv. 45 箭神');
    press('加入我的角色，第 6 席', seats());
    expect(rows()[5]).toBe('06青嵐Lv. 178 英雄');
    expect(seats().queryByRole('button', { name: /加入我的角色/ })).toBeNull();
  });

  it('選擇分身期間讀不到角色時不能確認，恢復後可以繼續', async () => {
    const { client } = await openSeats();
    press('加入我的角色，第 2 席', seats());
    const picker = dialog('加入我的角色');
    const confirm = () =>
      picker.getByRole<HTMLButtonElement>('button', { name: '確認加入' }).disabled;
    expect(confirm()).toBe(false);
    let offline = true;
    server.use(http.get(base + '/me', () => (offline ? HttpResponse.error() : undefined)));
    act(() => {
      void client.invalidateQueries({ queryKey: ['identity', 'me'] });
    });
    await waitFor(() => {
      expect(confirm()).toBe(true);
    });
    offline = false;
    await waitFor(
      () => {
        expect(confirm()).toBe(false);
      },
      { timeout: 5000 },
    );
    press('確認加入', picker);
    expect(rows()[1]).toBe('02青嵐Lv. 178 英雄');
  });

  it('移除分身要先確認，移除後恢復原本的條件', async () => {
    await openSeats();
    setCondition(2, { 最低等級: '100' });
    press('加入我的角色，第 2 席', seats());
    press('確認加入', dialog('加入我的角色'));
    press('移除，第 2 席', seats());
    const scope = dialog('移除分身');
    expect(scope.getByText('第 2 席 · Lv. 178 英雄')).toBeTruthy();
    press('取消', scope);
    expect(rows()[1]).toBe('02青嵐Lv. 178 英雄');
    press('移除，第 2 席', seats());
    press('移除', dialog('移除分身'));
    expect(rows()[1]).toBe('02職業不限Lv.100+');
  });

  it('只有一個角色時不顯示加入我的角色', async () => {
    serveMember({ items: [hoshino, shimo] });
    await openForm();
    fillBasics();
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    expect(seats().queryByRole('button', { name: /加入我的角色/ })).toBeNull();
  });

  it('最後一席有分身時不能縮減，移除後才能縮減，加回來時保留條件', async () => {
    await openSeats();
    setCondition(6, { 最低等級: '120' });
    press('加入我的角色，第 6 席', seats());
    press('確認加入', dialog('加入我的角色'));
    press('減少一席', seats());
    expect(alerts()).toEqual(['第 6 席已有角色，請先移除。']);
    expect(rows()).toHaveLength(6);
    press('移除，第 6 席', seats());
    press('移除', dialog('移除分身'));
    expect(seats().queryByRole('alert')).toBeNull();
    press('減少一席', seats());
    expect(rows()).toHaveLength(5);
    press('增加一席', seats());
    expect(rows()[5]).toBe('06職業不限Lv.120+');
  });

  it('人數維持在 1 到 6 之間，只剩房主時不能批次設定', async () => {
    await openSeats();
    const more = seats().getByRole<HTMLButtonElement>('button', { name: '增加一席' });
    const less = seats().getByRole<HTMLButtonElement>('button', { name: '減少一席' });
    expect(more.disabled).toBe(true);
    for (let count = 0; count < 5; count += 1) fireEvent.click(less);
    expect(rows()).toEqual(['01星野凜Lv. 156 主教房主']);
    expect(less.disabled).toBe(true);
    expect(more.disabled).toBe(false);
    expect(seats().getByRole<HTMLButtonElement>('button', { name: '批次設定' }).disabled).toBe(
      true,
    );
  });
});

describe('送出', () => {
  it('以目前角色為房主建立一次，成功後進入房間，返回時回到原本的大廳', async () => {
    const { router } = await openForm('/?type=BOSS');
    fillBasics();
    fill('遊戲頻道', '12');
    fill('招募備註', '打兩場');
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    await seats().findByRole('button', { name: '加入我的角色，第 2 席' });
    setCondition(3, { 最低等級: '140', 空位備註: '需要祈禱' }, '232');
    press('加入我的角色，第 2 席', seats());
    press('確認加入', dialog('加入我的角色'));
    for (let count = 0; count < 3; count += 1) press('減少一席', seats());
    await submit();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(roomPath);
    });
    expect(create.mock.calls).toEqual([
      [
        {
          kind: 'STANDARD',
          scope: 'PUBLIC',
          type: 'BOSS',
          leader_character_id: hoshino.id,
          title: '炎魔兩場',
          target_raid_id: raidTargets[0]?.id,
          note: '打兩場',
          channel: '12',
          scheduled_at: null,
          requires_password: false,
          requires_approval: false,
          allow_unlinked: true,
          slots: [
            {},
            { job_class_ids: [], min_level: null, max_level: null, note: '', character_id: aoi.id },
            {
              job_class_ids: [232],
              min_level: 140,
              max_level: null,
              note: '需要祈禱',
              character_id: null,
            },
          ],
        },
        expect.stringMatching(KEY),
      ],
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => {
      router.history.back();
    });
    await screen.findByRole('button', { name: 'BOSS' });
    expect(router.state.location.search).toEqual({ type: 'BOSS' });
  });

  it('快速隊伍一步建立，沒有出發時間與席位條件', async () => {
    const { router } = await openForm();
    press('快速隊伍', basics());
    fillBasics();
    expect(basics().queryByLabelText('出發時間')).toBeNull();
    fill('席位數', '3');
    press('建立房間', basics());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(roomPath);
    });
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      kind: 'QUICK',
      scheduled_at: null,
      slots: [{}, {}, {}],
    });
  });

  it('送出期間不能關閉或重複送出', async () => {
    const gate = pendingResponse();
    create.mockImplementationOnce(() => gate.promise);
    const { router } = await openSeats();
    await submit();
    expect(seats().getByRole<HTMLButtonElement>('button', { name: '處理中…' }).disabled).toBe(true);
    expect(seats().getByRole<HTMLButtonElement>('button', { name: '關閉' }).disabled).toBe(true);
    for (const control of seats().getAllByRole<HTMLButtonElement>('button')) {
      expect(control.matches(':disabled')).toBe(true);
    }
    gate.resolve(HttpResponse.json(party(2), { status: 201 }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(roomPath);
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('沒收到結果時保留內容，關閉再開啟後重送仍沿用同一把冪等鍵', async () => {
    create.mockImplementationOnce(() => HttpResponse.error());
    const { router } = await openSeats();
    setCondition(2, { 最低等級: '140' });
    await submit();
    expect(await seats().findByRole('alert')).toBeTruthy();
    press('關閉', seats());
    expect(screen.queryByRole('dialog')).toBeNull();
    press('建立房間');
    expect(rows()[1]).toBe('02職業不限Lv.140+');
    press('建立房間', seats());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(roomPath);
    });
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
  });

  it.each([
    ['傳到一半斷線', () => cutOff()],
    ['在 Safari 不完整', () => safariCutOff()],
    ['不完整', () => new HttpResponse('{"id":', createdHeaders)],
    ['缺少房間編號', () => HttpResponse.json({}, { status: 201 })],
    [
      '是空的',
      () => new HttpResponse(null, { ...createdHeaders, headers: { 'Content-Length': '0' } }),
    ],
  ])('房間已建立但回覆%s時說明連線失敗，再按一次沿用同一把冪等鍵並進入房間', async (_, reply) => {
    create.mockImplementationOnce(reply);
    const { router } = await openSeats();
    await submit();
    await waitFor(() => {
      expect(alerts()).toEqual(['無法連線到伺服器，請確認網路後再試']);
    });
    expect(create).toHaveBeenCalledOnce();
    press('建立房間', seats());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(roomPath);
    });
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
  });

  it.each([
    ['身分', ['/me']],
    ['角色清單', ['/me/characters']],
    ['身分與角色清單', ['/me', '/me/characters']],
  ])(
    '沒收到結果後%s也讀取失敗，已選的分身仍在原本的席位，再按一次送出相同內容',
    async (_, paths) => {
      create.mockImplementationOnce(() => HttpResponse.error());
      const app = await openSeats();
      press('加入我的角色，第 2 席', seats());
      press('確認加入', dialog('加入我的角色'));
      await submit();
      await seats().findByRole('alert');
      await loseCharacters(app, paths);
      expect(rows()[1]).toBe('02青嵐Lv. 178 英雄');
      press('建立房間', seats());
      await waitFor(() => {
        expect(app.router.state.location.pathname).toBe(roomPath);
      });
      expect(create.mock.calls[0]?.[0].slots?.[1]?.character_id).toBe(aoi.id);
      expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
    },
  );

  it.each([
    ['停用', { is_active: false }, '02職業不限等級不限', null],
    ['刪除', { is_active: false, player_code: null }, '02職業不限等級不限', null],
    ['改名', { name: '青空' }, '02青空Lv. 178 英雄', aoi.id],
  ])(
    '讀到分身已%s後送出，沒收到結果又讀不到角色時，照最後讀到的顯示並送出相同內容',
    async (_, change, seat, id) => {
      const identity = serveMember();
      create.mockImplementationOnce(() => HttpResponse.error());
      const app = await openSeats();
      press('加入我的角色，第 2 席', seats());
      identity.state.items = [hoshino, { ...aoi, ...change }];
      await readCharacters(app);
      expect(rows()[1]).toBe(seat);
      await submit();
      await seats().findByRole('alert');
      await loseCharacters(app, ['/me', '/me/characters']);
      expect(rows()[1]).toBe(seat);
      press('建立房間', seats());
      await waitFor(() => {
        expect(app.router.state.location.pathname).toBe(roomPath);
      });
      expect(create.mock.calls[0]?.[0].slots?.[1]?.character_id).toBe(id);
      expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
    },
  );

  it.each([
    [409, 'IDENTITY_CHARACTER_UNAVAILABLE', '這個角色已停用，請先啟用。'],
    [404, 'IDENTITY_CHARACTER_NOT_FOUND', '這個角色已刪除或不存在。'],
  ] as const)(
    '讀不到本人的角色時照原本的分身送出，後端回 %i %s 時不進入房間並說明原因',
    async (status, code, message) => {
      create.mockImplementationOnce(() => problem(status, code));
      const app = await openSeats();
      press('加入我的角色，第 2 席', seats());
      press('確認加入', dialog('加入我的角色'));
      await loseCharacters(app, ['/me', '/me/characters']);
      await submit();
      await waitFor(() => {
        expect(alerts()).toEqual([message]);
      });
      expect(create.mock.calls.map(([body]) => body.slots?.[1]?.character_id)).toEqual([aoi.id]);
      expect(rows()[1]).toBe('02青嵐Lv. 178 英雄');
      expect(app.router.state.location.pathname).toBe('/');
    },
  );

  it('分身改為目前角色後讀不到角色時，只當房主，不重複放在席位上', async () => {
    const identity = serveMember();
    const app = await openSeats();
    press('加入我的角色，第 2 席', seats());
    expect(rows()[1]).toBe('02青嵐Lv. 178 英雄');
    identity.state.me = { ...identity.state.me, character: aoi };
    act(() => {
      void app.client.invalidateQueries({ queryKey: ['identity', 'me'] });
    });
    await waitFor(() => {
      expect(rows()[0]).toContain('青嵐');
    });
    await loseCharacters(app, ['/me']);
    expect(rows()[1]).toBe('02職業不限等級不限');
    await submit();
    const body = create.mock.calls[0]?.[0];
    expect([body?.leader_character_id, body?.slots?.[1]?.character_id]).toEqual([aoi.id, null]);
  });

  it('改過席位條件或房間名稱後視為新的操作，換新的冪等鍵', async () => {
    create.mockImplementation(() => HttpResponse.error());
    await openSeats();
    await submit();
    await seats().findByRole('alert');
    setCondition(2, { 最低等級: '140' });
    press('建立房間', seats());
    await seats().findByRole('alert');
    press('上一步', seats());
    fill('房間名稱', '炎魔三場');
    press('下一步', basics());
    await screen.findByRole('dialog', { name: '設定空位' });
    press('建立房間', seats());
    await seats().findByRole('alert');
    expect(
      create.mock.calls.map(([body]) => [body.title, body.slots?.[1]?.min_level ?? null]),
    ).toEqual([
      ['炎魔兩場', null],
      ['炎魔兩場', 140],
      ['炎魔三場', 140],
    ]);
    expect(new Set(create.mock.calls.map(([, key]) => key)).size).toBe(3);
  });

  it('改過密碼後視為新的操作，換新的冪等鍵', async () => {
    create.mockImplementationOnce(() => HttpResponse.error());
    await openForm();
    fillBasics();
    press('快速隊伍', basics());
    press('密碼', basics());
    fill('房間密碼', 'maple');
    press('建立房間', basics());
    expect(await basics().findByRole('alert')).toBeTruthy();
    fill('房間密碼', 'orange');
    press('建立房間', basics());
    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(2);
    });
    expect(create.mock.calls.map(([body]) => body.password)).toEqual(['maple', 'orange']);
    expect(create.mock.calls[1]?.[1]).not.toBe(create.mock.calls[0]?.[1]);
  });

  it('已有角色在其他即時隊伍時說明原因，視窗與內容保留', async () => {
    create.mockImplementationOnce(() => problem(409, 'PARTY_ACTIVITY_CONFLICT'));
    await openSeats();
    await submit();
    await waitFor(() => {
      expect(alerts()).toEqual(['你已有角色在其他即時隊伍，請先離開那支隊伍。']);
    });
    press('上一步', seats());
    expect(input('房間名稱').value).toBe('炎魔兩場');
  });

  it.each([
    ['title', '房間名稱', '標題必須為 1–64 字'],
    ['target', '挑戰目標', '找不到這個目標'],
    ['channel', '遊戲頻道', '頻道必須是 1–4 位數字'],
  ])('後端指出 %s 有誤時回到第一步，在「%s」說明原因', async (field, label, message) => {
    create.mockImplementationOnce(() => invalid(field, message));
    await openSeats();
    await submit();
    await screen.findByRole('dialog', { name: '建立房間' });
    expect(input(label).getAttribute('aria-invalid')).toBe('true');
    expect(alerts()).toEqual([message]);
    press('下一步', basics());
    expect(await screen.findByRole('dialog', { name: '設定空位' })).toBeTruthy();
  });

  it('後端指出席位有誤時留在第二步，說明是第幾席', async () => {
    create.mockImplementationOnce(() => invalid('slots[2].job_class_ids', '找不到職業 232'));
    await openSeats();
    await submit();
    expect((await seats().findByRole('alert')).textContent).toBe('第 3 席：找不到職業 232');
  });

  it('操作太頻繁時倒數，結束前不能送出', async () => {
    create.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openSeats();
    await submit();
    const wait = await seats().findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ });
    expect(wait.disabled).toBe(true);
  });

  it('建房被限流後關閉視窗，大廳的快速加入與建立房間也停用', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      publicRooms(() => HttpResponse.json({ items: [room(3, '拉圖斯')], next_cursor: null })),
    );
    create.mockImplementationOnce(() => limited('REQUEST_RATE_LIMITED', 30));
    await openSeats();
    await submit();
    await seats().findByRole('button', { name: /秒後可重試/ });
    press('關閉', seats());
    expect(button(/^(30|2\d) 秒後可重試$/).disabled).toBe(true);
    expect(button('建立房間').disabled).toBe(true);
    await advance(30_000);
    expect(button('快速加入').disabled).toBe(false);
    expect(button('建立房間').disabled).toBe(false);
  });

  it('離線時不能送出', async () => {
    await openSeats();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(seats().getByRole<HTMLButtonElement>('button', { name: '建立房間' }).disabled).toBe(
      true,
    );
    expect(seats().getByText('目前離線，恢復連線後就能繼續。')).toBeTruthy();
    vi.restoreAllMocks();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
  });

  it('關閉再開啟時保留內容，換帳號後清空', async () => {
    await openForm();
    fill('房間名稱', '炎魔兩場');
    press('取消', basics());
    press('建立房間');
    expect(input('房間名稱').value).toBe('炎魔兩場');
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    act(() => {
      notifySessionChanged();
    });
    await screen.findByRole('button', { name: /雨音/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    press('建立房間');
    await screen.findByRole('dialog', { name: '建立房間' });
    expect(input('房間名稱').value).toBe('');
  });

  it('登出後以同一個帳號登入時清空', async () => {
    const identity = serveMember();
    await openForm();
    fill('房間名稱', '炎魔兩場');
    press('取消', basics());
    identity.state.signedIn = false;
    act(() => {
      notifySessionChanged();
    });
    await screen.findByRole('button', { name: '登入' });
    identity.state.signedIn = true;
    act(() => {
      notifySessionChanged();
    });
    await screen.findByRole('button', { name: /星野凜/ });
    press('建立房間');
    await screen.findByRole('dialog', { name: '建立房間' });
    expect(input('房間名稱').value).toBe('');
  });

  it('離開大廳再回來時清空', async () => {
    const { router } = await openForm();
    fill('房間名稱', '炎魔兩場');
    press('取消', basics());
    await act(() => router.navigate({ to: '/parties/$partyId', params: { partyId: party(2).id } }));
    await screen.findByRole('heading', { name: '隊伍詳情' });
    await act(() => router.navigate({ to: '/' }));
    press('建立房間', within(await screen.findByRole('main')));
    await screen.findByRole('dialog', { name: '建立房間' });
    expect(input('房間名稱').value).toBe('');
  });

  it('送出期間換帳號時，不再進入房間', async () => {
    const gate = pendingResponse();
    create.mockImplementationOnce(() => gate.promise);
    const { router } = await openSeats();
    await submit();
    server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    gate.resolve(HttpResponse.json(party(2), { status: 201 }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(router.state.location.pathname).toBe('/');
  });
});
