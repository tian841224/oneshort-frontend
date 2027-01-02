import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient } from '../../../shared/api';
import {
  base,
  limited,
  otherAccount,
  pendingResponse,
  problem,
  roles,
  serveMember,
} from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

async function press(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

async function open(login_methods: { discord: boolean; pin: boolean }) {
  const backend = serveMember({
    items: [roles.hoshino],
    login_methods,
    account: { account_name: login_methods.pin ? 'MAPLE7' : null },
  });
  const assign = vi.fn();
  vi.stubGlobal('location', {
    href: 'http://localhost:3000/?room=12#chat',
    origin: 'http://localhost:3000',
    pathname: '/',
    search: '?room=12',
    hash: '#chat',
    assign,
  });
  const authorize = vi.fn<(intent: string | null) => Response | Promise<Response>>(() =>
    HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize?state=abc' }),
  );
  server.use(
    http.get(base + '/auth/discord/authorize', ({ request }) =>
      authorize(new URL(request.url).searchParams.get('intent')),
    ),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <IdentityProvider>
        <IdentityEntry />
        <button type="button">其他操作</button>
      </IdentityProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /星野凜/ }));
  return { ...backend, assign, authorize };
}

it('綁定 Discord 直接前往授權並記住原頁與用途，前往期間不能改做其他操作', async () => {
  const { assign, authorize } = await open({ discord: false, pin: true });
  await press('綁定 Discord');
  await waitFor(() => {
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      'https://discord.com/oauth2/authorize?state=abc',
    );
  });
  expect(authorize).toHaveBeenCalledExactlyOnceWith('link');
  expect(sessionStorage.getItem('oneshort.return-to')).toBe('/?room=12#chat');
  expect(sessionStorage.getItem('oneshort.discord-intent')).toBe('link');
  for (const name of ['綁定 Discord', '設定', '變更 PIN', '新增角色', '登出'])
    expect(button(name).disabled).toBe(true);
  fireEvent(window, new Event('pageshow'));
  expect(button('綁定 Discord').disabled).toBe(false);
});

it.each([
  ['連線中斷', () => HttpResponse.error(), '無法前往 Discord，請再試一次。'],
  [
    'Discord 異常',
    () => problem(503, 'IDENTITY_DISCORD_UNAVAILABLE'),
    'Discord 暫時無法使用，請稍後再試。',
  ],
  [
    '授權網址不屬於 Discord',
    () => HttpResponse.json({ authorize_url: 'https://discord.example/oauth2' }),
    '無法前往 Discord，請再試一次。',
  ],
])('取得授權網址時%s，留在原頁並在選單說明', async (_, failed, message) => {
  const { assign, authorize } = await open({ discord: false, pin: true });
  // 讀取遇到伺服器或網路錯誤會自動重試，授權則由使用者決定是否重試。
  authorize.mockImplementation(failed);
  const trigger = screen.getByRole('button', { expanded: true });
  await press('綁定 Discord');
  // 瀏覽器會在按下的按鈕停用後，把焦點移到頁面最外層。fireEvent 不移動焦點，由測試移開。
  act(() => {
    trigger.blur();
  });
  expect((await screen.findByRole('alert')).textContent).toBe(message);
  expect(button('綁定 Discord').disabled).toBe(false);
  expect(assign).not.toHaveBeenCalled();
  expect(sessionStorage).toHaveLength(0);
  // 訊息出現時選單可能還沒恢復偵測外部點擊。恢復後才會把焦點還給選單按鈕。
  await waitFor(() => {
    expect(document.activeElement).toBe(trigger);
  });
  fireEvent.pointerDown(button('其他操作'));
  fireEvent.click(button(/星野凜/));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('取得授權網址被限流時，倒數結束前不能再前往', async () => {
  const { authorize } = await open({ discord: false, pin: true });
  authorize.mockImplementationOnce(() => limited());
  await press('綁定 Discord');
  expect(
    (await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ })).disabled,
  ).toBe(true);
});

it('前往授權時登入已過期，開啟登入視窗', async () => {
  const { authorize, state, assign } = await open({ discord: false, pin: true });
  authorize.mockImplementationOnce(() => {
    state.signedIn = false;
    return problem(401, 'ACCESS_SESSION_REQUIRED');
  });
  await press('綁定 Discord');
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(assign).not.toHaveBeenCalled();
});

it('取得授權網址途中換成其他會員，留在原頁不前往 Discord', async () => {
  const { authorize, state, assign } = await open({ discord: false, pin: true });
  authorize.mockImplementationOnce(() => {
    // 其他分頁剛換人，這裡還沒收到通知。
    state.me = { ...state.me, account: { ...state.me.account, id: otherAccount.account.id } };
    return HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize?state=abc' });
  });
  await press('綁定 Discord');
  // 換人後收合選單。
  await waitFor(() => {
    expect(button(/星野凜/).getAttribute('aria-expanded')).toBe('false');
  });
  expect(authorize).toHaveBeenCalledOnce();
  expect(assign).not.toHaveBeenCalled();
  expect(sessionStorage).toHaveLength(0);
});

it('取得授權網址後讀不到目前身分，留在選單說明，不當成換人', async () => {
  const { authorize, assign, state } = await open({ discord: false, pin: true });
  authorize.mockImplementationOnce(() => {
    server.use(
      http.get(base + '/me', () => HttpResponse.error(), { once: true }),
      // 重讀需要時間，誤當成換人而清除身分時，選單會先消失。
      http.get(base + '/me', async () => {
        await delay(50);
        return HttpResponse.json(state.me);
      }),
    );
    return HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize?state=abc' });
  });
  await press('綁定 Discord');
  expect((await screen.findByRole('alert')).textContent).toBe('無法前往 Discord，請再試一次。');
  await expect(
    waitFor(
      () => {
        expect(screen.queryByRole('alert')).toBeNull();
      },
      { timeout: 300 },
    ),
  ).rejects.toThrow();
  expect(assign).not.toHaveBeenCalled();
  await press('綁定 Discord');
  await waitFor(() => {
    expect(assign).toHaveBeenCalledOnce();
  });
});

it('解除 Discord 前確認改用的登入帳號，完成後選單可重新綁定', async () => {
  const { unlink } = await open({ discord: true, pin: true });
  expect(button(/^Discord/).textContent).toBe('Discord已綁定');
  fireEvent.click(button(/^Discord/));
  const dialog = within(screen.getByRole('dialog', { name: '解除 Discord 綁定？' }));
  dialog.getByText('解除後，請用登入帳號 MAPLE7 和 PIN 登入。');
  expect(unlink).not.toHaveBeenCalled();
  unlink.mockImplementationOnce(() => HttpResponse.error());
  await press('解除綁定');
  await screen.findByText('無法連線到伺服器，請確認網路後再試');
  await press('解除綁定');
  await screen.findByRole('button', { name: '綁定 Discord' });
  expect(screen.queryByRole('dialog')).toBeNull();
  const keys = unlink.mock.calls.map(([key]) => key);
  expect(keys).toEqual([expect.stringMatching(/^[0-9a-f-]{36}$/), keys[0]]);
});

it('解除送出期間不能關閉，回應遺失但已解除時視為完成', async () => {
  const { unlink } = await open({ discord: true, pin: true });
  const answer = unlink.getMockImplementation();
  const gate = pendingResponse();
  unlink.mockImplementationOnce(() => gate.promise);
  fireEvent.click(button(/^Discord/));
  await press('解除綁定');
  await screen.findByRole('button', { name: '解除中…' });
  for (const name of ['解除中…', '取消', '關閉']) expect(button(name).disabled).toBe(true);
  void answer?.(null);
  gate.resolve(HttpResponse.error());
  await screen.findByRole('button', { name: '綁定 Discord' });
  expect(unlink).toHaveBeenCalledOnce();
});

it('只有 Discord 登入時不能解除，改為引導設定登入帳號', async () => {
  const { unlink } = await open({ discord: true, pin: false });
  fireEvent.click(button(/^Discord/));
  const dialog = within(screen.getByRole('dialog', { name: '無法解除 Discord 綁定' }));
  dialog.getByText('Discord 是目前唯一的登入方式，請先設定登入帳號和 PIN。');
  fireEvent.click(dialog.getByRole('button', { name: '設定登入帳號' }));
  screen.getByRole('dialog', { name: '設定登入帳號' });
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(unlink).not.toHaveBeenCalled();
});

it('後端判定 Discord 是唯一登入方式時，同樣引導設定登入帳號', async () => {
  const { unlink, state } = await open({ discord: true, pin: true });
  unlink.mockImplementationOnce(() => {
    state.me = { ...state.me, login_methods: { discord: true, pin: false } };
    return problem(409, 'IDENTITY_LAST_LOGIN_METHOD');
  });
  fireEvent.click(button(/^Discord/));
  await press('解除綁定');
  await screen.findByRole('dialog', { name: '無法解除 Discord 綁定' });
});

it('解除時帳號遭封禁，更新為未登入後仍說明原因', async () => {
  const { unlink, state } = await open({ discord: true, pin: true });
  unlink.mockImplementationOnce(() => {
    // 後端已登出這個帳號，但解除的回應不會通知身分變更。
    state.signedIn = false;
    return problem(403, 'IDENTITY_ACCOUNT_BANNED');
  });
  fireEvent.click(button(/^Discord/));
  await press('解除綁定');
  await screen.findByRole('button', { name: '登入', hidden: true });
  const dialog = within(screen.getByRole('dialog', { name: '無法解除 Discord 綁定' }));
  dialog.getByText('這個帳號已遭封禁。');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
});
