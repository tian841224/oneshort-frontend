import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { components } from '../../contract/openapi.gen';
import {
  base,
  guest,
  member,
  otherAccount,
  otherCharacter,
  pendingResponse,
  problem,
} from '../../features/identity/fixtures';
import { server } from '../../mocks/server';
import { routeTree } from '../../routeTree.gen';
import { createQueryClient, type ErrorCode, notifySessionChanged } from '../../shared/api';

type Me = components['schemas']['IdentityMeResponse'];
type Login = components['schemas']['IdentityDiscordLoginResponse'];

const callbackPath = '/auth/discord/callback';
const callbackUrl = callbackPath + '?code=4/ab%2Bc&state=0123e4';
const upgradeId = '01a23ecd-c647-7234-ba54-08e800177699';
const home = '/?room=12';
const upgraded: Me = {
  ...guest,
  account: { ...guest.account, kind: 'MEMBER' },
  character: { ...guest.character, player_code: 'ABC123' },
};
const linked: Me = { ...upgraded, account: { ...otherAccount.account, kind: 'MEMBER' } };

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

function answer(me: Me): Login {
  return {
    account: { id: me.account.id, kind: me.account.kind },
    character: me.character && {
      id: me.character.id,
      name: me.character.name,
      job_class_id: me.character.job_class_id,
      level: me.character.level,
      player_code: me.character.player_code,
    },
    guest_ended: null,
    upgrade_expires_at: null,
    upgrade_id: null,
  };
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  sessionStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function visit(
  path: string,
  before: Me | null = null,
  history = createMemoryHistory({ initialEntries: [path] }),
) {
  let current = before;
  const signIn = (me: Me | null, body: Login | null = me && answer(me)) => {
    current = me;
    return HttpResponse.json(body, { headers: { 'X-Oneshort-Session': 'changed' } });
  };
  const exchange = vi.fn<(query: Record<string, string>) => Response | Promise<Response>>(() =>
    signIn(linked),
  );
  const upgrade = vi.fn<(body: unknown) => Response | Promise<Response>>(() => signIn(upgraded));
  const authorize = vi.fn(() =>
    HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize?state=next' }),
  );
  server.use(
    http.get(base + '/me', () =>
      current ? HttpResponse.json(current) : problem(401, 'ACCESS_SESSION_REQUIRED'),
    ),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
    ),
    http.get(base + callbackPath, ({ request }) =>
      exchange(Object.fromEntries(new URL(request.url).searchParams)),
    ),
    http.post(base + '/auth/discord/upgrade', async ({ request }) => upgrade(await request.json())),
    http.get(base + '/auth/discord/authorize', authorize),
  );
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retryDelay: 1 } });
  const router = createRouter({
    routeTree,
    history,
  });
  await router.load();
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
  const at = (href: string) =>
    waitFor(() => {
      expect(router.state.location.href).toBe(href);
    });
  return { client, router, exchange, upgrade, authorize, signIn, at };
}

async function comeBack(before: Me | null = null) {
  sessionStorage.setItem('oneshort.return-to', home);
  return visit(callbackUrl, before);
}

function pendingUpgrade() {
  return HttpResponse.json(
    {
      ...answer(guest),
      upgrade_id: upgradeId,
      upgrade_expires_at: '2026-12-23T00:05:00Z',
    } satisfies Login,
    { status: 202 },
  );
}

async function openUpgrade() {
  const state = await visit('/', guest);
  state.exchange.mockImplementation(pendingUpgrade);
  sessionStorage.setItem('oneshort.return-to', home);
  act(() => {
    state.router.history.push(callbackUrl);
  });
  await screen.findByRole('dialog', { name: '確認角色資料' });
  await screen.findByRole('option', { name: '初心者' });
  return state;
}

async function submitUpgrade(code = ' abc123 ') {
  fill('角色代碼', code);
  await waitFor(() => {
    expect(button('確認升級').disabled).toBe(false);
  });
  fireEvent.click(button('確認升級'));
}

it('已綁定的帳號登入後回原頁，授權碼只送一次，不留在網址、快取或儲存空間', async () => {
  const gate = pendingResponse();
  sessionStorage.setItem('oneshort.return-to', home);
  const state = await visit('/');
  state.exchange.mockImplementationOnce(() => gate.promise);
  act(() => {
    state.router.history.push(callbackUrl);
  });
  expect((await screen.findByText('正在完成 Discord 登入…')).closest('[role=status]')).toBeTruthy();
  await waitFor(() => {
    expect(state.exchange).toHaveBeenCalledOnce();
  });
  await state.at(callbackPath);
  const kept = [state.client.getMutationCache().getAll(), state.client.getQueryCache().getAll()]
    .flat()
    .map((item) => item.state);
  expect(
    JSON.stringify([kept, Object.entries(sessionStorage), Object.entries(localStorage)]),
  ).not.toMatch(/ab\+c|0123e4/);
  gate.resolve(state.signIn(linked));
  await screen.findByRole('button', { name: /雨音/ });
  await state.at(home);
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(state.exchange).toHaveBeenCalledExactlyOnceWith({ code: '4/ab+c', state: '0123e4' });
  expect(sessionStorage.length).toBe(0);
});

it('未綁定且未登入時建立新會員，回原頁後開啟建立角色', async () => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, signIn, at } = await visit('/');
  exchange.mockImplementation(() => signIn(member));
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByRole('dialog', { name: '建立角色' });
  await at(home);
  fireEvent.click(button('取消'));
  expect(button('會員')).toBeTruthy();
});

it('訪客用已綁定的 Discord 登入就換成該會員，不顯示訪客資料', async () => {
  const { at, upgrade } = await comeBack(guest);
  await at(home);
  await screen.findByRole('button', { name: /#ABC123/ });
  expect(screen.queryByText('訪客')).toBeNull();
  expect(upgrade).not.toHaveBeenCalled();
});

it('訪客用新的 Discord 時確認角色資料，補上代碼後原地升級並回原頁', async () => {
  const { upgrade, exchange, at } = await openUpgrade();
  expect(field('角色名稱').value).toBe('雨音');
  expect(field('職業').value).toBe('0');
  expect(field('等級').value).toBe('1');
  expect(button('確認升級').disabled).toBe(true);
  await submitUpgrade();
  await screen.findByRole('button', { name: /#ABC123/ });
  await at(home);
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(exchange).toHaveBeenCalledOnce();
  expect(upgrade).toHaveBeenCalledExactlyOnceWith({
    upgrade_id: upgradeId,
    name: '雨音',
    job_class_id: 0,
    level: 1,
    player_code: 'ABC123',
  });
  expect(sessionStorage.length).toBe(0);
});

it.each<[string, Me]>([
  ['帳號', { ...upgraded, account: { ...linked.account } }],
  [
    '角色',
    {
      ...upgraded,
      character: { ...guest.character, id: otherCharacter.character.id, player_code: 'ABC123' },
    },
  ],
])('升級後的%s與原訪客不同時，提示身分已變更', async (_, actual) => {
  const { upgrade, signIn, at } = await openUpgrade();
  upgrade.mockImplementation(() => signIn(actual));
  await submitUpgrade();
  await screen.findByRole('dialog', { name: '身分已變更' });
  await at(home);
});

it('升級的角色代碼重複時標在欄位，改填後可直接重送', async () => {
  const { upgrade, at } = await openUpgrade();
  upgrade.mockImplementationOnce(() => problem(409, 'IDENTITY_PLAYER_CODE_TAKEN'));
  await submitUpgrade();
  await screen.findByText('這個角色代碼已被使用，請換一組。');
  expect(field('角色代碼').getAttribute('aria-invalid')).toBe('true');
  expect(button('確認升級').disabled).toBe(true);
  await submitUpgrade('XYZ789');
  await at(home);
  expect(upgrade).toHaveBeenCalledTimes(2);
});

it('升級送出期間不能關閉或重送，連線失敗保留輸入並可重試', async () => {
  const { upgrade, at } = await openUpgrade();
  const gate = pendingResponse();
  upgrade.mockImplementationOnce(() => gate.promise);
  await submitUpgrade();
  await screen.findByRole('button', { name: '升級中…' });
  for (const name of ['升級中…', '取消', '關閉']) expect(button(name).disabled).toBe(true);
  gate.resolve(HttpResponse.error());
  await screen.findByText('無法連線到伺服器，請確認網路後再試');
  expect(field('角色代碼').value).toBe(' abc123 ');
  fireEvent.click(button('確認升級'));
  await at(home);
  expect(upgrade).toHaveBeenCalledTimes(2);
});

it('升級其實已成功但回應遺失時，重讀身分後直接回原頁', async () => {
  const { upgrade, signIn, at } = await openUpgrade();
  upgrade.mockImplementationOnce(() => {
    signIn(upgraded);
    return HttpResponse.error();
  });
  await submitUpgrade();
  await at(home);
  await screen.findByRole('button', { name: /#ABC123/ });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(upgrade).toHaveBeenCalledOnce();
});

it('升級被限流時顯示倒數，倒數結束前不能送出', async () => {
  const { upgrade } = await openUpgrade();
  upgrade.mockImplementationOnce(() => {
    const response = problem(429, 'REQUEST_RATE_LIMITED');
    response.headers.set('Retry-After', '30');
    return response;
  });
  await submitUpgrade();
  expect(
    (await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ })).disabled,
  ).toBe(true);
  expect(upgrade).toHaveBeenCalledOnce();
});

it('取消升級維持訪客身分回原頁', async () => {
  const { upgrade, at } = await openUpgrade();
  fireEvent.click(button('取消'));
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('訪客')).toBeTruthy();
  expect(upgrade).not.toHaveBeenCalled();
});

it('升級期間在其他分頁換了身分，就放棄原本的升級並回原頁', async () => {
  const { signIn, upgrade, at } = await openUpgrade();
  signIn(linked);
  notifySessionChanged();
  await at(home);
  expect(screen.queryByRole('dialog', { name: '確認角色資料' })).toBeNull();
  expect(upgrade).not.toHaveBeenCalled();
});

it('授權過期時保留訪客，重新授權仍記得原頁', async () => {
  const assign = vi.fn();
  const { upgrade, authorize } = await openUpgrade();
  upgrade.mockImplementationOnce(() => problem(400, 'IDENTITY_OAUTH_STATE_INVALID'));
  await submitUpgrade();
  await screen.findByRole('dialog', { name: 'Discord 授權已過期' });
  expect(screen.getByText('訪客身分仍然保留。', { exact: false })).toBeTruthy();
  vi.stubGlobal('location', {
    href: 'http://localhost:3000/',
    origin: 'http://localhost:3000',
    assign,
  });
  fireEvent.click(button('重新授權'));
  await waitFor(() => {
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      'https://discord.com/oauth2/authorize?state=next',
    );
  });
  expect(authorize).toHaveBeenCalledOnce();
  expect(sessionStorage.getItem('oneshort.return-to')).toBe(home);
});

it('授權過期後取消，以訪客身分回原頁', async () => {
  const { upgrade, at } = await openUpgrade();
  upgrade.mockImplementationOnce(() => problem(400, 'IDENTITY_OAUTH_STATE_INVALID'));
  await submitUpgrade();
  await screen.findByRole('dialog', { name: 'Discord 授權已過期' });
  fireEvent.click(button('取消'));
  await at(home);
  expect(screen.getByText('訪客')).toBeTruthy();
});

it('升級時訪客身分已失效，回原頁後重新登入', async () => {
  const { upgrade, signIn, at } = await openUpgrade();
  upgrade.mockImplementationOnce(() => {
    signIn(null);
    return problem(401, 'ACCESS_SESSION_REQUIRED');
  });
  await submitUpgrade();
  await at(home);
  await screen.findByRole('dialog', { name: '快速登入' });
});

const loginPage = '/auth/login?returnTo=%2F%3Froom%3D12';

it.each<[number, ErrorCode, string]>([
  [409, 'IDENTITY_DISCORD_TAKEN', 'Discord 登入失敗，請再試一次。'],
  [403, 'IDENTITY_ACCOUNT_BANNED', '這個帳號已被封禁，無法登入。'],
])('升級回 %i %s 時改到登入頁說明原因', async (status, code, message) => {
  const { upgrade, at } = await openUpgrade();
  upgrade.mockImplementationOnce(() => problem(status, code));
  await submitUpgrade();
  await screen.findByText(message);
  await at(loginPage);
});

it.each<[number, ErrorCode, string]>([
  [400, 'IDENTITY_OAUTH_STATE_INVALID', 'Discord 登入失敗，請再試一次。'],
  [502, 'IDENTITY_OAUTH_FAILED', 'Discord 登入失敗，請再試一次。'],
  [500, 'SYSTEM_INTERNAL_ERROR', 'Discord 登入失敗，請再試一次。'],
  [503, 'IDENTITY_DISCORD_UNAVAILABLE', 'Discord 暫時無法使用，請稍後再試。'],
  [429, 'REQUEST_RATE_LIMITED', 'Discord 暫時無法使用，請稍後再試。'],
  [403, 'IDENTITY_ACCOUNT_BANNED', '這個帳號已被封禁，無法登入。'],
])('回呼 %i %s 時在登入頁顯示原因，關閉後回原頁', async (status, code, message) => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/');
  exchange.mockImplementation(() => problem(status, code));
  act(() => {
    router.history.push(callbackUrl);
  });
  const dialog = await screen.findByRole('dialog', { name: '快速登入' });
  await at(loginPage);
  expect(screen.getByRole('alert').textContent).toBe(message);
  expect(dialog.contains(screen.getByRole('alert'))).toBe(true);
  expect(sessionStorage.length).toBe(0);
  fireEvent.click(button('取消'));
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(exchange).toHaveBeenCalledOnce();
});

it('封禁結束了原訪客時，重讀為未登入後仍顯示封禁原因', async () => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, signIn, at } = await visit('/', guest);
  exchange.mockImplementation(() => {
    signIn(null);
    const response = problem(403, 'IDENTITY_ACCOUNT_BANNED');
    response.headers.set('X-Oneshort-Session', 'changed');
    return response;
  });
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByText('這個帳號已被封禁，無法登入。');
  await at(loginPage);
  expect(button('訪客登入')).toBeTruthy();
  expect(screen.queryByText('身分已變更')).toBeNull();
});

it('封禁沒有結束訪客時保留訪客身分，不當成已退出', async () => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/', guest);
  exchange.mockImplementation(() => problem(403, 'IDENTITY_ACCOUNT_BANNED'));
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByText('這個帳號已被封禁，無法登入。');
  expect(screen.queryByRole('button', { name: '訪客登入' })).toBeNull();
  fireEvent.click(button('取消'));
  await at(home);
  expect(screen.getByText('訪客')).toBeTruthy();
});

it.each([
  ['在 Discord 按取消', '?error=access_denied&error_description=denied&state=abc'],
  ['重新整理已清除參數的回呼頁', ''],
])('%s時直接回原頁，不顯示錯誤', async (_, search) => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { exchange, at } = await visit(callbackPath + search);
  await at(home);
  await screen.findByRole('button', { name: '登入' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(exchange).not.toHaveBeenCalled();
  expect(sessionStorage.length).toBe(0);
});

it('Discord 回報其他錯誤時視為登入失敗', async () => {
  const { exchange, at } = await visit(callbackPath + '?error=server_error&state=abc');
  await screen.findByText('Discord 登入失敗，請再試一次。');
  await at('/auth/login');
  expect(exchange).not.toHaveBeenCalled();
});

it('沒有可用的原頁紀錄時回首頁', async () => {
  sessionStorage.setItem('oneshort.return-to', '//evil.example');
  const { at } = await visit(callbackUrl);
  await at('/');
  await screen.findByRole('button', { name: /雨音/ });
});

it.each(['//example.com', '/\\example.com', 'https://example.com', '/auth/login'])(
  '登入頁的返回位置 %s 不是可用的站內路徑時改回首頁',
  async (returnTo) => {
    const { at } = await visit('/auth/login?returnTo=' + encodeURIComponent(returnTo));
    await screen.findByRole('dialog', { name: '快速登入' });
    expect(screen.queryByRole('alert')).toBeNull();
    await at('/auth/login');
    fireEvent.click(button('關閉'));
    await at('/');
  },
);

it('會員開啟登入頁時直接回原頁，不開視窗', async () => {
  const { at } = await visit(loginPage, linked);
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('在登入頁完成快速登入後回原頁', async () => {
  const { signIn, at } = await visit(loginPage);
  await screen.findByRole('dialog', { name: '快速登入' });
  server.use(http.post(base + '/auth/quick-login', () => signIn(linked)));
  fill('登入帳號', 'maple1');
  fill('PIN', '0123');
  const submit = within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
    name: '登入',
  });
  await waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  fireEvent.click(submit);
  await at(home);
  await screen.findByRole('button', { name: /雨音/ });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each([
  ['未登入', null],
  ['訪客', guest],
] as const)('%s的身分也讀不到時，重試後仍顯示登入失敗原因並可回原頁', async (_, me) => {
  let healthy = true;
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/', me);
  server.use(
    http.get(base + '/me', () => {
      if (!healthy) return problem(503, 'SYSTEM_SHUTTING_DOWN');
      return me ? HttpResponse.json(me) : problem(401, 'ACCESS_SESSION_REQUIRED');
    }),
  );
  exchange.mockImplementation(() => {
    healthy = false;
    return problem(503, 'IDENTITY_DISCORD_UNAVAILABLE');
  });
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByRole('button', { name: '重試' });
  await at(loginPage);
  healthy = true;
  fireEvent.click(button('重試'));
  expect(await screen.findByText('Discord 暫時無法使用，請稍後再試。')).toBeTruthy();
  expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '訪客登入' }) === null).toBe(me !== null);
  fireEvent.click(button('取消'));
  await at(home);
});

it('會員重讀身分失敗後才從 Discord 返回時，重試後顯示失敗原因再回原頁', async () => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { client, router, exchange, at } = await visit('/', linked);
  await screen.findByRole('button', { name: /雨音/ });
  let healthy = false;
  server.use(
    http.get(base + '/me', () =>
      healthy ? HttpResponse.json(linked) : problem(429, 'REQUEST_RATE_LIMITED'),
    ),
  );
  await act(() => client.refetchQueries());
  exchange.mockImplementation(() => problem(400, 'IDENTITY_OAUTH_STATE_INVALID'));
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByRole('button', { name: '重試' });
  await at(loginPage);
  healthy = true;
  fireEvent.click(button('重試'));
  const dialog = await screen.findByRole('dialog', { name: '登入失敗' });
  expect(within(dialog).getByRole('alert').textContent).toBe('Discord 登入失敗，請再試一次。');
  fireEvent.click(button('返回'));
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each<[number, ErrorCode, string]>([
  [400, 'IDENTITY_OAUTH_STATE_INVALID', 'Discord 登入失敗，請再試一次。'],
  [502, 'IDENTITY_OAUTH_FAILED', 'Discord 登入失敗，請再試一次。'],
  [503, 'IDENTITY_DISCORD_UNAVAILABLE', 'Discord 暫時無法使用，請稍後再試。'],
  [403, 'IDENTITY_ACCOUNT_BANNED', '這個帳號已被封禁，無法登入。'],
])('已是會員時，回呼 %i %s 只顯示原因，返回後仍是原會員', async (status, code, message) => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/', linked);
  exchange.mockImplementation(() => problem(status, code));
  act(() => {
    router.history.push(callbackUrl);
  });
  const dialog = await screen.findByRole('dialog', { name: '登入失敗' });
  expect(within(dialog).getByRole('alert').textContent).toBe(message);
  await at(loginPage);
  fireEvent.click(button('返回'));
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button(/雨音/)).toBeTruthy();
});

it.each([
  ['連線中斷', () => HttpResponse.error()],
  ['伺服器異常', () => problem(500, 'SYSTEM_INTERNAL_ERROR')],
] as const)('%s但其實已登入成功時，直接回原頁，不顯示失敗', async (_, respond) => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, signIn, at } = await visit('/');
  exchange.mockImplementation(() => {
    signIn(linked);
    return respond();
  });
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByRole('button', { name: /雨音/ });
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each([
  ['未登入', null],
  ['訪客', guest],
] as const)('%s返回時連線中斷，重讀身分後在快速登入顯示原因', async (_, me) => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/', me);
  exchange.mockImplementation(() => HttpResponse.error());
  act(() => {
    router.history.push(callbackUrl);
  });
  const dialog = await screen.findByRole('dialog', { name: '快速登入' });
  expect(within(dialog).getByRole('alert').textContent).toBe('Discord 登入失敗，請再試一次。');
  fireEvent.click(button('取消'));
  await at(home);
});

it.each([
  ['未登入', null],
  ['訪客', guest],
  ['會員', linked],
] as const)('%s的身分讀不到時，不重試而按取消就回原頁', async (_, me) => {
  let healthy = true;
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/', me);
  server.use(
    http.get(base + '/me', () => {
      if (!healthy) return problem(503, 'SYSTEM_SHUTTING_DOWN');
      return me ? HttpResponse.json(me) : problem(401, 'ACCESS_SESSION_REQUIRED');
    }),
  );
  exchange.mockImplementation(() => {
    healthy = false;
    return problem(503, 'IDENTITY_DISCORD_UNAVAILABLE');
  });
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByRole('button', { name: '重試' });
  await at(loginPage);
  fireEvent.click(button('取消'));
  await at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('失敗原因只顯示一次，登入成功後再回到登入頁時直接回原頁', async () => {
  sessionStorage.setItem('oneshort.return-to', home);
  const { router, exchange, at } = await visit('/');
  exchange.mockImplementation(() => problem(503, 'IDENTITY_DISCORD_UNAVAILABLE'));
  act(() => {
    router.history.push(callbackUrl);
  });
  await screen.findByText('Discord 暫時無法使用，請稍後再試。');
  await at(loginPage);
  cleanup();
  const again = await visit(loginPage, linked, router.history);
  await again.at(home);
  expect(screen.queryByRole('dialog')).toBeNull();
});
