import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import { base, guest, member, problem } from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function setup(current: typeof member | null) {
  const jobs = vi.fn(() =>
    HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
  );
  const create = vi.fn(() => HttpResponse.error());
  server.use(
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
  return { jobs, create };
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
  expect(button(/退出訪客身分.*尚未開放/).hasAttribute('disabled')).toBe(true);
  fireEvent.click(button('登入／成為會員'));
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
  expect(button(/使用 Discord 登入/).hasAttribute('disabled')).toBe(true);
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
  fireEvent.click(button(/主題/));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  fireEvent.click(button('取消'));
  expect(document.activeElement).toBe(trigger);
});

it.each([guest.character, null])('會員僅呈現目前角色及本階段可用操作 %j', async (character) => {
  const { jobs } = await setup({ ...member, character });
  const trigger = button(character ? /雨音/ : '會員');
  fireEvent.click(trigger);
  if (character) await screen.findByText('目前');
  else {
    expect(screen.getByText('尚未建立角色')).toBeTruthy();
    expect(jobs).not.toHaveBeenCalled();
  }
  expect(button(character ? '角色清單' : '建立角色')).toBeTruthy();
  expect(button('設定')).toBeTruthy();
  expect(button(/綁定帳號.*尚未開放/).hasAttribute('disabled')).toBe(true);
  expect(button(/登出.*尚未開放/).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByText(/登入／成為會員|切換|退出訪客身分/)).toBeNull();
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
