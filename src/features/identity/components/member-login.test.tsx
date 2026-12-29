import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient } from '../../../shared/api';
import { base, limited, pendingResponse, problem, roles, serveMember } from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });

async function press(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
  if (name === '設定登入帳號' || name === '變更 PIN')
    await screen.findByLabelText(name === '變更 PIN' ? '目前的 PIN' : 'PIN');
}

async function open(options?: Parameters<typeof serveMember>[0]) {
  const backend = serveMember({ items: [roles.hoshino], ...options });
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <IdentityEntry />
      </IdentityProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /星野凜/ }));
  return { ...backend, client };
}

const discordOnly = {
  account: { account_name: null },
  login_methods: { discord: true, pin: false },
};

it('只有打開 PIN 視窗才下載表單，下載失敗時可重試，不會送出 PIN', async () => {
  const { client, pin } = await open();
  client.setQueryDefaults(['pin-dialog'], { retry: false });
  expect(client.getQueryState(['pin-dialog'])).toBeUndefined();
  vi.doMock('./pin-dialog', () => {
    throw new Error('下載失敗');
  });
  try {
    fireEvent.click(button('變更 PIN'));
    await screen.findByText('無法載入 PIN 表單，請重試。');
    expect(screen.queryByLabelText('目前的 PIN')).toBeNull();
  } finally {
    vi.doUnmock('./pin-dialog');
  }
  await press('重試');
  await screen.findByLabelText('目前的 PIN');
  expect(pin).not.toHaveBeenCalled();
});

async function changePin(current = '0123', next = '567890') {
  await press('變更 PIN');
  fill('目前的 PIN', current);
  fill('新的 PIN', next);
  await press('變更');
}

async function preparePin(options?: typeof discordOnly) {
  if (options) {
    await press('設定登入帳號');
    fill('登入帳號', 'MAPLE7');
    fill('PIN', '0123');
  } else {
    await press('變更 PIN');
    fill('目前的 PIN', '0123');
    fill('新的 PIN', '567890');
  }
  const submit = button(options ? '儲存' : '變更');
  await waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  return submit;
}

it.each([
  ['首次設定', discordOnly, () => problem(503, 'SYSTEM_INTERNAL_ERROR')],
  ['變更', undefined, () => HttpResponse.error()],
  ['首次設定遇到限流', discordOnly, () => limited('REQUEST_RATE_LIMITED', 3)],
  ['變更遇到限流', undefined, () => limited('REQUEST_RATE_LIMITED', 3)],
] as const)('%s前無法核對身分，提示 PIN 未送出，重試只查身分', async (label, options, failure) => {
  const { pin, state } = await open(options);
  const submit = await preparePin(options);
  const read = vi
    .fn<() => Response>(() => HttpResponse.json(state.me))
    .mockImplementationOnce(failure);
  server.use(http.get(base + '/me', read));
  vi.useFakeTimers();
  const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  try {
    fireEvent.click(submit);
    await tick(100);
    screen.getByRole('dialog', { name: 'PIN 未送出' });
    expect(screen.queryByLabelText(/PIN/, { selector: 'input' })).toBeNull();
    expect(pin).not.toHaveBeenCalled();
    if (label.includes('限流')) {
      expect(button('3 秒後可重試').disabled).toBe(true);
      await tick(2899);
      const retry = button('1 秒後可重試');
      expect(retry.disabled).toBe(true);
      fireEvent.click(retry);
      await tick(101);
    }
    expect(read).toHaveBeenCalledOnce();
    expect(button('重試').disabled).toBe(false);
    fireEvent.click(button('重試'));
    await tick(100);
    expect(read).toHaveBeenCalledTimes(2);
    button(/星野凜/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pin).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it('其他分頁正在變更身分，首次設定 PIN 不排隊，使用者再次按下儲存才會送出', async () => {
  const { pin } = await open(discordOnly);
  const submit = await preparePin(discordOnly);
  const lock = vi
    .spyOn(navigator.locks, 'request')
    .mockImplementationOnce((_name, _options, run) => Promise.resolve(run(null)));
  try {
    fireEvent.click(submit);
    await screen.findByText('其他分頁正在處理操作，請稍後再試。');
    expect(lock).toHaveBeenCalledExactlyOnceWith(
      'oneshort-session',
      { ifAvailable: true },
      expect.any(Function),
    );
    expect(pin).not.toHaveBeenCalled();
    await press('儲存');
    await screen.findByRole('button', { name: '變更 PIN' });
    expect(pin).toHaveBeenCalledExactlyOnceWith({ account_name: 'MAPLE7', pin: '0123' });
  } finally {
    lock.mockRestore();
  }
});

it('只有 Discord 登入的會員設定登入帳號和 PIN，維持登入並改為可變更 PIN', async () => {
  const { pin } = await open(discordOnly);
  expect(screen.queryByRole('button', { name: '變更 PIN' })).toBeNull();
  await press('設定登入帳號');
  const dialog = within(screen.getByRole('dialog', { name: '設定登入帳號' }));
  dialog.getByText('4 至 16 碼半形英數字');
  dialog.getByText('4 至 6 位數字');
  expect(button('儲存').disabled).toBe(true);
  fill('登入帳號', 'ab3');
  await screen.findByText('登入帳號請輸入 4 至 16 碼半形英數字。');
  fill('PIN', '12a4');
  await screen.findByText('PIN 請輸入 4 至 6 位半形數字。');
  expect(button('儲存').disabled).toBe(true);
  fill('登入帳號', ' maple7 ');
  fill('PIN', '0123');
  await press('儲存');
  await screen.findByRole('button', { name: '變更 PIN' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('button', { name: '設定登入帳號' })).toBeNull();
  expect(pin).toHaveBeenCalledExactlyOnceWith({ account_name: 'MAPLE7', pin: '0123' });
});

it('登入帳號已被使用時標在欄位並保留 PIN，改填後可重送', async () => {
  const { pin } = await open(discordOnly);
  pin.mockImplementationOnce(() => problem(409, 'IDENTITY_ACCOUNT_NAME_TAKEN'));
  await press('設定登入帳號');
  fill('登入帳號', 'MAPLE7');
  fill('PIN', '0123');
  await press('儲存');
  await screen.findByText('這個登入帳號已被使用，請換一組。');
  expect(input('登入帳號').getAttribute('aria-invalid')).toBe('true');
  expect(input('PIN').value).toBe('0123');
  fill('登入帳號', 'MAPLE8');
  await press('儲存');
  await screen.findByRole('button', { name: '變更 PIN' });
  expect(pin).toHaveBeenLastCalledWith({ account_name: 'MAPLE8', pin: '0123' });
});

it.each([
  ['已設定', true],
  ['未設定', false],
])('設定登入帳號沒收到結果，重讀身分確認%s才決定完成或重試', async (_, done) => {
  const { pin } = await open(discordOnly);
  const answer = pin.getMockImplementation();
  pin.mockImplementationOnce((body) => {
    if (done) void answer?.(body);
    return HttpResponse.error();
  });
  await press('設定登入帳號');
  fill('登入帳號', 'MAPLE7');
  fill('PIN', '0123');
  await press('儲存');
  if (!done) {
    await screen.findByText('無法連線到伺服器，請確認網路後再試');
    expect(input('PIN').value).toBe('0123');
    await press('儲存');
  }
  await screen.findByRole('button', { name: '變更 PIN' });
  expect(pin).toHaveBeenCalledTimes(done ? 1 : 2);
});

it('先前已設定過登入帳號時說明原因，不當成這次的 PIN 已儲存，並改為可變更 PIN', async () => {
  const { pin } = await open(discordOnly);
  const answer = pin.getMockImplementation();
  pin.mockImplementationOnce(() => {
    // 其他裝置先完成，或前一次的回應遺失。後端要求提供目前的 PIN。
    void answer?.({ account_name: 'MAPLE7', pin: '0123' });
    return problem(400, 'IDENTITY_PIN_INVALID', 'current_pin');
  });
  await press('設定登入帳號');
  fill('登入帳號', 'MAPLE7');
  fill('PIN', '567890');
  await press('儲存');
  expect((await screen.findByRole('alert')).textContent).toBe(
    '先前已設定登入帳號和 PIN。要更換 PIN，請從選單選「變更 PIN」。',
  );
  await press('取消');
  fireEvent.click(button(/星野凜/));
  await screen.findByRole('button', { name: '變更 PIN' });
});

it('變更 PIN 後登出，開啟登入視窗並帶入帳號，PIN 不留在快取或儲存空間', async () => {
  const { pin, client } = await open();
  const login = vi.fn<(body: unknown) => Response>(() =>
    problem(401, 'IDENTITY_INVALID_CREDENTIALS'),
  );
  server.use(
    http.post(base + '/auth/quick-login', async ({ request }) => login(await request.json())),
  );
  await press('變更 PIN');
  const dialog = within(screen.getByRole('dialog', { name: '變更 PIN' }));
  dialog.getByText('變更後，所有裝置都要用新的 PIN 重新登入。');
  expect(input('目前的 PIN').autocomplete).toBe('current-password');
  expect(input('新的 PIN').autocomplete).toBe('new-password');
  fill('目前的 PIN', '0123');
  fill('新的 PIN', '567890');
  await press('變更');
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(screen.getByText('PIN 已變更，請用新的 PIN 登入。').getAttribute('role')).toBe('status');
  expect(input('登入帳號').value).toBe('MAPLE7');
  expect(input('PIN').value).toBe('');
  expect(pin).toHaveBeenCalledExactlyOnceWith({ current_pin: '0123', pin: '567890' });
  const kept = JSON.stringify([
    client
      .getQueryCache()
      .getAll()
      .map(({ queryKey, state }) => [queryKey, state.data]),
    client
      .getMutationCache()
      .getAll()
      .map(({ state }) => state.variables),
    Object.entries(localStorage),
    Object.entries(sessionStorage),
    window.location.href,
  ]);
  expect(kept).not.toMatch(/0123"|567890/);
  fill('PIN', '567890');
  const submit = within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
    name: '登入',
  });
  await waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  fireEvent.click(submit);
  await screen.findByText('登入帳號或 PIN 有誤，請重新輸入。');
  expect(login).toHaveBeenCalledExactlyOnceWith({
    account_name: 'MAPLE7',
    pin: '567890',
    intent: 'login',
  });
});

it('目前的 PIN 有誤時標在該欄位，保留新的 PIN，不登出', async () => {
  const { pin } = await open();
  pin.mockImplementationOnce(() => problem(401, 'IDENTITY_INVALID_CREDENTIALS'));
  await changePin();
  await screen.findByText('目前的 PIN 有誤，請重新輸入。');
  expect(input('目前的 PIN').getAttribute('aria-invalid')).toBe('true');
  expect(input('新的 PIN').getAttribute('aria-invalid')).toBe('false');
  expect(input('新的 PIN').value).toBe('567890');
  expect(button('變更').disabled).toBe(true);
  fill('目前的 PIN', '1234');
  await press('變更');
  await screen.findByRole('dialog', { name: '快速登入' });
});

it('PIN 錯誤次數過多時倒數，關閉重開仍不能送出', async () => {
  const { pin } = await open();
  pin.mockImplementationOnce(() => limited('IDENTITY_TOO_MANY_ATTEMPTS'));
  await changePin();
  await screen.findByText('PIN 錯誤次數過多，請稍後再試。');
  expect(button(/秒後可重試/).disabled).toBe(true);
  fireEvent.click(button('取消'));
  fireEvent.click(button(/星野凜/));
  await press('變更 PIN');
  expect(input('目前的 PIN').value).toBe('');
  fill('目前的 PIN', '0123');
  fill('新的 PIN', '567890');
  expect(button(/秒後可重試/).disabled).toBe(true);
  expect(pin).toHaveBeenCalledOnce();
});

it('送出期間不能關閉或重送', async () => {
  const { pin, signedOut } = await open();
  const gate = pendingResponse();
  pin.mockImplementationOnce(() => gate.promise);
  await changePin();
  await screen.findByRole('button', { name: '變更中…' });
  for (const name of ['變更中…', '取消', '關閉']) expect(button(name).disabled).toBe(true);
  gate.resolve(signedOut());
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(pin).toHaveBeenCalledOnce();
});

const unconfirmed = '無法確認 PIN 是否已變更。請先試新的 PIN，不行再用原本的 PIN。';

it.each([
  ['後端無法確認', () => problem(503, 'SYSTEM_INTERNAL_ERROR')],
  ['連線中斷', () => HttpResponse.error()],
])('變更 PIN %s且已登出時，重新登入並說明先試新的 PIN', async (_, failed) => {
  const { pin, state } = await open();
  pin.mockImplementationOnce(() => {
    state.signedIn = false;
    return failed();
  });
  await changePin();
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(screen.getByText(unconfirmed).getAttribute('role')).toBe('status');
  expect(input('登入帳號').value).toBe('MAPLE7');
  expect(pin).toHaveBeenCalledOnce();
});

it('變更 PIN 結果不明但仍在登入狀態時，只顯示說明，返回後維持原身分', async () => {
  const { pin } = await open();
  pin.mockImplementationOnce(() => problem(503, 'SYSTEM_INTERNAL_ERROR'));
  await changePin();
  const dialog = await screen.findByRole('dialog', { name: '無法確認 PIN' });
  within(dialog).getByText(unconfirmed);
  fireEvent.click(button('返回'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button(/星野凜/)).toBeTruthy();
});
