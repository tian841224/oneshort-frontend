import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import { base, guest, member, pendingResponse, problem } from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const role = {
  ...guest.character,
  is_active: true,
  is_primary: true,
  created_at: '2026-12-20T00:00:00Z',
} satisfies components['schemas']['IdentityCharacterResponse'];

async function setup(current: typeof member | null) {
  const jobs = vi.fn(() =>
    HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
  );
  const create = vi.fn(() => HttpResponse.error());
  const roles = vi.fn(() =>
    HttpResponse.json({
      items: current?.character
        ? [
            {
              ...role,
              name: '青嵐',
              id: '01a23ecd-c647-7234-ba54-08e800177600',
              is_primary: false,
            },
            role,
          ]
        : [],
      next_cursor: null,
    }),
  );
  server.use(
    http.get(base + '/me/characters', roles),
    http.get(base + '/me', () =>
      current ? HttpResponse.json(current) : problem(401, 'ACCESS_SESSION_REQUIRED'),
    ),
    http.get(base + '/catalog/job-classes', jobs),
    http.post(base + '/guest-sessions', create),
  );
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <IdentityEntry />
        <button type="button">其他操作</button>
      </IdentityProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(client.getQueryData(['identity', 'me'])).toEqual(current);
    expect(screen.queryByText('正在確認目前身分…')).toBeNull();
  });
  return { jobs, create, roles };
}

it('未登入並列設定文字與登入，保留單一設定視窗', async () => {
  await setup(null);
  const settings = button('設定');
  expect(settings.textContent).toBe('設定');
  expect(settings.querySelector('svg')).toBeNull();
  expect(button('登入')).toBeTruthy();
  fireEvent.click(settings);
  expect(screen.getByRole('dialog', { name: '設定' })).toBeTruthy();
  fireEvent.click(button('關閉'));
  expect(document.activeElement).toBe(settings);
});

it('訪客從名稱選單登入或成為會員，取消直接收合，不建立第二名訪客', async () => {
  const { jobs, create } = await setup(guest);
  const trigger = button(/雨音/);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('設定')).toBeNull();
  expect(screen.queryByText(/成為會員/)).toBeNull();
  expect(jobs).not.toHaveBeenCalled();
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  await screen.findByText(/初心者.*Lv\. 1/);
  expect(screen.queryByText(/退出訪客身分|尚未開放|登出|綁定/)).toBeNull();
  fireEvent.click(button('登入／成為會員'));
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
  expect(button(/使用 Discord 登入/).hasAttribute('disabled')).toBe(false);
  expect(screen.getByLabelText('登入帳號')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '訪客登入' })).toBeNull();
  expect(screen.queryByText(/繼續以訪客身分使用/)).toBeNull();
  fireEvent.click(button('取消'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(create).not.toHaveBeenCalled();
});

it('角色選單能以 Esc 或外部操作收合，進入設定後關閉回到角色名稱', async () => {
  await setup(guest);
  const trigger = button(/雨音/);
  fireEvent.click(trigger);
  const settings = button('設定');
  settings.focus();
  fireEvent.keyDown(settings, { key: 'Escape' });
  expect(document.activeElement).toBe(trigger);
  expect(screen.queryByText('設定')).toBeNull();
  fireEvent.click(trigger);
  fireEvent.pointerDown(button('其他操作'));
  expect(screen.queryByText('設定')).toBeNull();
  fireEvent.click(trigger);
  fireEvent.focusIn(button('其他操作'));
  expect(screen.queryByText('設定')).toBeNull();
  fireEvent.click(trigger);
  fireEvent.click(button('設定'));
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  fireEvent.click(button('取消'));
  expect(document.activeElement).toBe(trigger);
});

it('會員選單直接列出全部角色，目前角色在最前面', async () => {
  const { roles } = await setup({ ...member, character: guest.character });
  expect(roles).not.toHaveBeenCalled();
  const trigger = button(/雨音/);
  fireEvent.click(trigger);
  await screen.findByRole('button', { name: '切換青嵐' });
  const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '');
  expect(Array.from(menu?.querySelectorAll('button') ?? [], (item) => item.textContent)).toEqual([
    expect.stringMatching(/^編輯雨雨音.*Lv\. 1目前$/),
    expect.stringMatching(/^編輯青青嵐.*Lv\. 1$/),
    '切換',
    '新增角色',
    '設定',
    '設定登入帳號',
    'Discord已綁定',
    '登出',
  ]);
  expect(screen.getAllByText('雨音')).toHaveLength(2);
  expect(screen.queryByText(/尚未開放|角色清單|登入／成為會員|退出訪客身分/)).toBeNull();
});

it('會員選單的操作各自開啟視窗，關閉後焦點回到選單按鈕，不送出請求', async () => {
  const { create } = await setup({ ...member, character: guest.character });
  const trigger = button(/雨音/);
  for (const [name, title] of [
    [/^編輯.*雨音/, '編輯角色'],
    [/^編輯.*青嵐/, '編輯角色'],
    ['切換青嵐', '補上角色代碼'],
    ['新增角色', '新增角色'],
    ['設定登入帳號', '設定登入帳號'],
    [/^Discord.*已綁定$/, '無法解除 Discord 綁定'],
  ] as const) {
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('button', { name }));
    expect(screen.getByRole('dialog', { name: title })).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button('關閉'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  }
  expect(create).not.toHaveBeenCalled();
});

it('沒有角色的會員確認清單為空後，從選單建立第一個角色', async () => {
  const { jobs, roles } = await setup(member);
  fireEvent.click(button('會員'));
  expect(await screen.findByText('尚未建立角色')).toBeTruthy();
  expect(jobs).not.toHaveBeenCalled();
  expect(screen.queryByText(/新增角色|切換|目前/)).toBeNull();
  fireEvent.click(button('建立角色'));
  expect(screen.getByRole('dialog', { name: '建立角色' })).toBeTruthy();
  expect(roles).toHaveBeenCalledOnce();
});

it('換人後關閉既有選單，訪客升級入口隨即移除', async () => {
  await setup(guest);
  fireEvent.click(button(/雨音/));
  expect(button('登入／成為會員')).toBeTruthy();
  server.use(http.get(base + '/me', () => HttpResponse.json(member)));
  notifySessionChanged();
  const next = await screen.findByRole('button', { name: '會員' });
  expect(next.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('登入／成為會員')).toBeNull();
});

it('遊戲代碼緊鄰角色名稱，無代碼時不顯示井字號或登入資料', async () => {
  await setup({ ...member, character: { ...guest.character, player_code: 'AB123456' } });
  const trigger = button(/雨音.*#AB123456/);
  fireEvent.click(trigger);
  expect(screen.getAllByText('#AB123456')).toHaveLength(2);
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  notifySessionChanged();
  await screen.findByRole('button', { name: /訪客.*雨音/ });
  expect(screen.queryByText(/^#/)).toBeNull();
});

function signedOut() {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  return new HttpResponse(null, { status: 204, headers: { 'X-Oneshort-Session': 'changed' } });
}

async function openMember() {
  const current = { ...member, character: guest.character };
  await setup(current);
  const logout = vi.fn<() => Response | Promise<Response>>(signedOut);
  server.use(http.post(base + '/auth/logout', () => logout()));
  fireEvent.click(button(/雨音/));
  await screen.findByRole('button', { name: '切換青嵐' });
  return logout;
}

it('會員按登出後直接登出，不另外確認，送出期間不能重按', async () => {
  const logout = await openMember();
  const gate = pendingResponse();
  logout.mockImplementationOnce(() => gate.promise);
  fireEvent.click(button('登出'));
  await waitFor(() => {
    expect(button('登出').hasAttribute('disabled')).toBe(true);
  });
  fireEvent.click(button('登出'));
  expect(screen.queryByRole('dialog')).toBeNull();
  gate.resolve(signedOut());
  await screen.findByRole('button', { name: '登入' });
  expect(screen.queryByText('雨音')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(logout).toHaveBeenCalledOnce();
});

it.each([
  ['連線中斷', () => HttpResponse.error()],
  ['後端無法處理', () => problem(503, 'SYSTEM_SHUTTING_DOWN')],
  ['請求被限流', () => problem(429, 'REQUEST_RATE_LIMITED')],
])('登出時%s就維持原身分並顯示錯誤，可以重試', async (_, failed) => {
  const logout = await openMember();
  logout.mockImplementationOnce(failed);
  fireEvent.click(button('登出'));
  expect((await screen.findByRole('alert')).textContent).toBe('登出失敗，請再試一次。');
  expect(screen.getAllByText('雨音')).toHaveLength(2);
  fireEvent.click(button('登出'));
  await waitFor(() => {
    expect(screen.queryByRole('alert')).toBeNull();
  });
  await screen.findByRole('button', { name: '登入' });
  expect(logout).toHaveBeenCalledTimes(2);
});

it('登出送出期間不收合選單，失敗時看得到錯誤，之後才能收合', async () => {
  const logout = await openMember();
  const gate = pendingResponse();
  logout.mockImplementationOnce(() => gate.promise);
  const trigger = screen.getAllByRole('button', { name: /雨音/ })[0];
  if (!trigger) throw new Error('找不到角色選單');
  fireEvent.click(button('登出'));
  await waitFor(() => {
    expect(button('登出').hasAttribute('disabled')).toBe(true);
  });
  const operations = [
    /雨音.*目前$/,
    /^編輯.*青嵐/,
    '切換青嵐',
    '新增角色',
    '設定',
    '設定登入帳號',
    /^Discord.*已綁定$/,
  ];
  for (const name of operations) {
    expect(button(name).hasAttribute('disabled')).toBe(true);
  }
  fireEvent.pointerDown(button('其他操作'));
  fireEvent.focusIn(button('其他操作'));
  fireEvent.keyDown(trigger, { key: 'Escape' });
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  gate.resolve(problem(503, 'SYSTEM_SHUTTING_DOWN'));
  expect((await screen.findByRole('alert')).textContent).toBe('登出失敗，請再試一次。');
  for (const name of operations) {
    expect(button(name).hasAttribute('disabled')).toBe(false);
  }
  fireEvent.pointerDown(button('其他操作'));
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
});

it('離線時不能登出，恢復連線後可以', async () => {
  const logout = await openMember();
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    fireEvent(window, new Event('offline'));
    expect(button('登出').hasAttribute('disabled')).toBe(true);
    fireEvent.click(button('登出'));
    expect(logout).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    fireEvent(window, new Event('online'));
    fireEvent.click(button('登出'));
    await screen.findByRole('button', { name: '登入' });
    expect(logout).toHaveBeenCalledOnce();
  } finally {
    online.mockRestore();
    fireEvent(window, new Event('online'));
  }
});

it('登出失敗的訊息在收合選單後清除，重新展開不再顯示', async () => {
  const logout = await openMember();
  logout.mockImplementationOnce(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
  fireEvent.click(button('登出'));
  await screen.findByRole('alert');
  fireEvent.pointerDown(button('其他操作'));
  fireEvent.click(button(/雨音/));
  await screen.findByRole('button', { name: '切換青嵐' });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(button('登出').hasAttribute('disabled')).toBe(false);
});

it('沒有目前角色的會員在登出送出期間，不能改開設定或建立角色', async () => {
  await setup(member);
  const gate = pendingResponse();
  server.use(http.post(base + '/auth/logout', () => gate.promise));
  fireEvent.click(button('會員'));
  fireEvent.click(button('登出'));
  await waitFor(() => {
    expect(button('登出').hasAttribute('disabled')).toBe(true);
  });
  for (const name of ['設定', '建立角色', /^Discord.*已綁定$/]) {
    fireEvent.click(button(name));
    expect(button(name).hasAttribute('disabled')).toBe(true);
  }
  expect(screen.queryByRole('dialog')).toBeNull();
  gate.resolve(problem(503, 'SYSTEM_SHUTTING_DOWN'));
  expect((await screen.findByRole('alert')).textContent).toBe('登出失敗，請再試一次。');
  for (const name of ['設定', '建立角色']) {
    expect(button(name).hasAttribute('disabled')).toBe(false);
  }
});

it('登出時身分已失效，視為已登出，不要求重新登入', async () => {
  const logout = await openMember();
  logout.mockImplementationOnce(() => {
    signedOut();
    return problem(401, 'ACCESS_SESSION_REQUIRED');
  });
  fireEvent.click(button('登出'));
  await screen.findByRole('button', { name: '登入' });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(logout).toHaveBeenCalledOnce();
});
