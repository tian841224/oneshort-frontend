import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { createQueryClient } from '../../../shared/api';
import { base, guest, pendingResponse, problem } from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

type Update = components['schemas']['IdentityUpdateCharacterRequest'];

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const card = () =>
  within(screen.getByRole('dialog', { name: '我的角色' })).getByRole('button', { name: /雨音/ });
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });

async function open() {
  let role: typeof guest.character = guest.character;
  const update = vi.fn<(body: Update, key: string | null) => Response | Promise<Response>>(
    (body) => {
      role = {
        ...role,
        name: (body.name ?? role.name).trim(),
        level: body.level ?? role.level,
        job_class_id: body.job_class_id ?? role.job_class_id,
      };
      const saved: components['schemas']['IdentityCharacterResponse'] = {
        ...role,
        is_active: true,
        is_primary: true,
        created_at: '2026-12-20T00:00:00Z',
      };
      return HttpResponse.json(saved);
    },
  );
  server.use(
    http.get(base + '/me', () => HttpResponse.json({ ...guest, character: role })),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({
        items: [
          { id: 0, name: '初心者' },
          { id: 232, name: '主教' },
        ],
        next_cursor: null,
      }),
    ),
    http.patch(base + '/me/characters/' + guest.character.id, async ({ request }) =>
      update((await request.json()) as Update, request.headers.get('Idempotency-Key')),
    ),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <IdentityProvider>
        <IdentityEntry />
      </IdentityProvider>
    </QueryClientProvider>,
  );
  const trigger = await screen.findByRole('button', { name: /雨音/ });
  fireEvent.click(trigger);
  await screen.findByText(/初心者 · Lv\. 1/);
  const row = screen.getAllByRole('button', { name: /雨音/ }).find((item) => item !== trigger);
  if (!row) throw new Error('選單應列出目前角色');
  fireEvent.click(row);
  return { trigger, update };
}

async function edit() {
  const state = await open();
  fireEvent.click(card());
  await screen.findByRole('option', { name: '主教' });
  return state;
}

it('訪客的我的角色只有目前角色與註冊會員，關閉後焦點回到選單按鈕', async () => {
  const { trigger } = await open();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  const panel = within(screen.getByRole('dialog', { name: '我的角色' }));
  expect(panel.getAllByRole('button').map((item) => item.textContent)).toEqual([
    '',
    '雨雨音初心者 · Lv. 1訪客',
    '註冊會員',
  ]);
  expect(panel.queryByText(/登入方式|訪客身分|結束訪客/)).toBeNull();
  fireEvent.click(button('關閉'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('註冊會員直接停在註冊頁籤，取消後焦點回到選單按鈕', async () => {
  const { trigger } = await open();
  fireEvent.click(button('註冊會員'));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(screen.getByRole('dialog', { name: '成為會員' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: '註冊' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(button('取消'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('編輯角色帶入目前資料，返回不保留未儲存的修改', async () => {
  const { update } = await edit();
  expect(screen.getByRole('dialog', { name: '編輯角色' })).toBeTruthy();
  expect(input('角色名稱').value).toBe('雨音');
  expect(input('職業').value).toBe('0');
  expect(input('等級').value).toBe('1');
  expect(screen.queryByLabelText('角色代碼')).toBeNull();
  fill('角色名稱', '青嵐');
  fireEvent.click(button('返回'));
  expect(screen.getByRole('dialog', { name: '我的角色' }).textContent).toContain('雨音');
  fireEvent.click(card());
  expect(input('角色名稱').value).toBe('雨音');
  expect(update).not.toHaveBeenCalled();
});

it.each([
  ['角色名稱', '　 ', '暱稱請輸入 1 至 20 個字，不能只有空白'],
  [
    '角色名稱',
    '一二三四五六七八九十一二三四五六七八九十一',
    '暱稱請輸入 1 至 20 個字，不能只有空白',
  ],
  ['等級', '0', '等級請輸入 1 至 200 的整數'],
  ['等級', '201', '等級請輸入 1 至 200 的整數'],
])('%s填「%s」時顯示原因並停用儲存', async (name, value, message) => {
  await edit();
  await waitFor(() => {
    expect(button('儲存').disabled).toBe(false);
  });
  fill(name, value);
  await screen.findByText(message);
  expect(button('儲存').disabled).toBe(true);
});

it('儲存只送名稱、職業與等級，回到我的角色顯示新值', async () => {
  const { trigger, update } = await edit();
  fill('角色名稱', '星野凜');
  fill('職業', '232');
  fill('等級', '156');
  await waitFor(() => {
    expect(button('儲存').disabled).toBe(false);
  });
  fireEvent.click(button('儲存'));
  const panel = await screen.findByRole('dialog', { name: '我的角色' });
  expect(panel.textContent).toContain('星野凜');
  expect(panel.textContent).toContain('主教 · Lv. 156');
  expect(trigger.textContent).toContain('星野凜');
  expect(update).toHaveBeenCalledExactlyOnceWith(
    { name: '星野凜', job_class_id: 232, level: 156 },
    expect.stringMatching(/^[0-9a-f-]{36}$/),
  );
});

it('儲存期間不能關閉或重送，連線失敗保留輸入，重試沿用同一把鍵', async () => {
  const { update } = await edit();
  const gate = pendingResponse();
  update.mockImplementationOnce(() => gate.promise);
  fill('角色名稱', '青嵐');
  await waitFor(() => {
    expect(button('儲存').disabled).toBe(false);
  });
  fireEvent.click(button('儲存'));
  await waitFor(() => {
    expect(update).toHaveBeenCalledOnce();
  });
  for (const name of ['儲存中…', '返回', '關閉']) expect(button(name).disabled).toBe(true);
  gate.resolve(HttpResponse.error());
  await screen.findByText('無法連線到伺服器，請確認網路後再試');
  expect(input('角色名稱').value).toBe('青嵐');
  fireEvent.click(button('儲存'));
  await screen.findByRole('dialog', { name: '我的角色' });
  expect(update).toHaveBeenCalledTimes(2);
  expect(update.mock.calls[1]?.[1]).toBe(update.mock.calls[0]?.[1]);
});

it('後端指出欄位錯誤時標在該欄位，修正後換一把鍵重送', async () => {
  const { update } = await edit();
  update.mockImplementationOnce(() =>
    HttpResponse.json(
      {
        type: 'about:blank',
        title: '測試錯誤',
        status: 422,
        code: 'IDENTITY_PROFILE_INVALID',
        detail: '',
        errors: [{ field: 'level', code: 'invalid', message: '等級不符合規則' }],
      },
      { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
    ),
  );
  fill('等級', '199');
  await waitFor(() => {
    expect(button('儲存').disabled).toBe(false);
  });
  fireEvent.click(button('儲存'));
  await screen.findByText('等級不符合規則');
  expect(input('等級').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  fill('等級', '198');
  await waitFor(() => {
    expect(button('儲存').disabled).toBe(false);
  });
  fireEvent.click(button('儲存'));
  await screen.findByRole('dialog', { name: '我的角色' });
  expect(update.mock.calls[1]?.[1]).not.toBe(update.mock.calls[0]?.[1]);
});

it('儲存被限流時顯示倒數，返回再進入仍不能提前送出', async () => {
  const { update } = await edit();
  update.mockImplementationOnce(() => {
    const response = problem(429, 'REQUEST_RATE_LIMITED');
    response.headers.set('Retry-After', '30');
    return response;
  });
  fill('角色名稱', '青嵐');
  await waitFor(() => {
    expect(button('儲存').disabled).toBe(false);
  });
  fireEvent.click(button('儲存'));
  expect(
    (await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ })).disabled,
  ).toBe(true);
  fireEvent.click(button('返回'));
  fireEvent.click(card());
  expect(button(/秒後可重試/).disabled).toBe(true);
  expect(update).toHaveBeenCalledOnce();
});
