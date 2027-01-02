import { test, expect, type Page, type Request } from '@playwright/test';
import type { components } from '../src/contract/openapi.gen';
import { localConnection } from '../scripts/local-https';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';
import { sessionCookieChecks } from './session-cookie';

const { frontend, backend } = localConnection(process.env);

// trace 會記錄 Cookie 與 Set-Cookie。登入案例只保留測試結果與布林斷言。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);

test('@smoke @session 建立測試身分後跨來源讀回相同帳號與角色', async ({ page, context }) => {
  await visit(page, '/e2e/session.html');
  expect(new URL(page.url()).origin, 'session 驗收需設定本機 HTTPS 憑證與私鑰').toBe(
    'https://localhost:3000',
  );
  expect(backend, 'session 驗收需使用本機 HTTPS 後端').toBe('https://localhost:8080');
  await expect(page.getByRole('button', { name: '建立測試身分' })).toBeEnabled();
  const [session, me] = await Promise.all([
    page
      .waitForResponse(
        (res) =>
          res.url() === backend + '/api/v3/dev/sessions' && res.request().method() === 'POST',
      )
      .then((response) => {
        expect(response.status(), 'POST /dev/sessions').toBe(200);
        return response;
      }),
    page.waitForResponse(backend + '/api/v3/me'),
    page.getByRole('button', { name: '建立測試身分' }).click(),
  ]);
  expect(me.request().method()).toBe('GET');
  for (const response of [session, me]) {
    expect(await response.request().headerValue('origin')).toBe(frontend);
    expect(await response.headerValue('access-control-allow-origin')).toBe(frontend);
    expect(await response.headerValue('access-control-allow-credentials')).toBe('true');
    const exposed = await response.headerValue('access-control-expose-headers');
    expect(exposed?.toLowerCase().split(/,\s*/)).toEqual(
      expect.arrayContaining(['x-oneshort-session', 'retry-after', 'idempotent-replayed']),
    );
  }
  expect(await session.headerValue('x-oneshort-session')).toBe('changed');
  await expect(page.getByLabel('Session 事件')).toHaveText('changed');
  const { issuedSecurely, sentSameCookie } = sessionCookieChecks(
    await session.headerValues('set-cookie'),
    await me.request().headerValue('cookie'),
  );
  expect(issuedSecurely, '建立身分時應核發 Secure、HttpOnly 的 session cookie').toBe(true);
  const stored = (await context.cookies()).find(({ name }) => name === 'oneshort_session');
  expect(stored !== undefined, '瀏覽器應儲存 oneshort_session cookie').toBe(true);
  expect(stored?.secure).toBe(true);
  expect(stored?.httpOnly).toBe(true);
  expect(sentSameCookie, 'GET /me 應送出建立身分時核發的同一個 cookie').toBe(true);
  expect(me.status()).toBe(200);
  await expect(page.getByLabel('帳號比對')).toHaveText('一致');
  await expect(page.getByLabel('帳號類型')).toHaveText('MEMBER');
  await expect(page.getByLabel('角色比對')).toHaveText('一致');
  await verifyPage(page);
  await checkPolicy(page);
});

test('@session @identity 正式大廳原地建角，橫向小螢幕與離線時保留輸入，取消可返回', async ({
  page,
  context,
}) => {
  let writes = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url() === backend + '/api/v3/guest-sessions')
      writes++;
  });
  await visit(page, '/');
  const login = page.getByRole('banner').getByRole('button', { name: '登入' });
  await login.click();
  await page.getByRole('button', { name: /訪客登入/ }).click();
  const dialog = page.getByRole('dialog', { name: '建立角色' });
  const name = dialog.getByLabel('角色名稱');
  await name.fill('雨音');
  await dialog.getByLabel('職業').selectOption({ label: '初心者' });
  await dialog.getByLabel('等級').fill('200');
  const submit = dialog.getByRole('button', { name: '建立角色' });
  await expect(submit).toBeEnabled();
  await verifyPage(page);
  expect((await dialog.boundingBox())?.height).toBe(454);
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await expect(submit).toBeInViewport();
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await verifyPage(page);
  }
  await context.setOffline(true);
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole('status')).toContainText('目前離線');
  await context.setOffline(false);
  await expect(submit).toBeEnabled();
  await expect(name).toHaveValue('雨音');
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(login).toBeFocused();
  expect(new URL(page.url()).pathname).toBe('/');
  expect(writes).toBe(0);
  await checkPolicy(page);
});

test('@smoke @session @identity 首次建角和原地升級，其他分頁及重新整理後讀回同一角色', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  expect(backend).toBe('https://localhost:8080');
  expect(frontend).toBe('https://localhost:3000');
  let writes = 0;
  let catalogs = 0;
  context.on('request', (request) => {
    if (request.method() === 'POST' && request.url() === backend + '/api/v3/guest-sessions')
      writes++;
    // 大廳也會讀職業名稱，這裡只計算測試頁為了建角而讀取的次數。
    if (
      request.url() === backend + '/api/v3/catalog/job-classes' &&
      request.frame().url() === frontend + '/e2e/guest.html'
    )
      catalogs++;
  });
  const [anonymous] = await Promise.all([
    page.waitForResponse(backend + '/api/v3/me'),
    visit(page, '/'),
  ]);
  expect(anonymous.status()).toBe(401);
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const login = page.getByRole('banner').getByRole('button', { name: '登入' });
  await login.click();
  await expect(page.getByRole('dialog', { name: '快速登入' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(login).toBeFocused();
  expect(new URL(page.url()).pathname).toBe('/');
  await checkPolicy(page);
  const other = await context.newPage();
  await watchPolicy({ page: other });
  for (const tab of [other, page]) {
    await visit(tab, '/e2e/guest.html');
    expect(new URL(tab.url()).origin).toBe(frontend);
    await expect(tab.getByLabel('目前身分')).toHaveText('未登入');
  }
  const source = page.getByLabel('篩選條件');
  await source.fill('主教');
  const list = page.getByRole('region', { name: '成員清單' });
  const scrollTop = await list.evaluate(
    (el) => {
      el.scrollTop = 180;
      return el.scrollTop;
    },
    undefined,
    { timeout: 3000 },
  );
  expect(scrollTop).toBeGreaterThan(0);
  const target = page.getByRole('button', { name: '選擇第二位成員' });
  await target.click();
  const loginDialog = page.getByRole('dialog', { name: '快速登入' });
  await expect(loginDialog).toBeVisible();
  await expect(loginDialog.getByRole('button', { name: /使用 Discord 登入/ })).toBeEnabled();
  await expect(loginDialog.getByRole('tab', { name: '登入' })).toBeEnabled();
  await verifyPage(page);
  await page.getByRole('button', { name: '取消' }).click();
  await expect(target).toBeFocused();
  await expect(list).toHaveJSProperty('scrollTop', scrollTop);
  await expect(source).toHaveValue('主教');
  await expect(page.getByLabel('已接續的對象')).toBeEmpty();
  expect(writes).toBe(0);
  expect(catalogs).toBe(0);
  await target.click();
  const initial = await loginDialog.elementHandle();
  await loginDialog.getByRole('button', { name: '訪客登入' }).click();
  const dialog = page.getByRole('dialog', { name: '建立角色' });
  await expect(dialog).toBeVisible();
  await expect(loginDialog).toHaveCount(0);
  expect(await dialog.evaluate((node, previous) => node === previous, initial)).toBe(true);
  await initial.dispose();
  await expect(dialog.getByRole('heading', { name: '建立角色' })).toBeFocused();
  await expect(dialog.getByLabel(/代碼|PIN/)).toHaveCount(0);
  const bounds = await dialog.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(bounds?.width).toBe(Math.min(360, width - 32));
  expect(bounds?.x).toBe((width - (bounds?.width ?? 0)) / 2);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await other.getByRole('button', { name: '更新測試名單' }).click();
  await expect(page.getByText('選擇第二位成員已改名')).toBeAttached();
  const nickname = '訪客' + crypto.randomUUID().slice(0, 8);
  await page.getByLabel('角色名稱').fill(' ' + nickname + ' ');
  await page.getByLabel('職業').selectOption({ label: '初心者' });
  await page.getByLabel('等級').fill('1');
  expect(catalogs).toBe(1);
  expect(writes).toBe(0);
  await verifyPage(page);
  const [{ response: created, attempts }, me, synced] = await Promise.all([
    submitGuest(page),
    page.waitForResponse(backend + '/api/v3/me', { timeout: 50_000 }),
    other.waitForResponse(backend + '/api/v3/me', { timeout: 50_000 }),
  ]);
  expect(created.request().postDataJSON()).toEqual({
    name: ' ' + nickname + ' ',
    job_class_id: 0,
    level: 1,
  });
  expect(await created.headerValue('x-oneshort-session')).toBe('changed');
  const cookie = sessionCookieChecks(
    await created.headerValues('set-cookie'),
    await me.request().headerValue('cookie'),
  );
  expect(cookie.issuedSecurely && cookie.sentSameCookie).toBe(true);
  expect(me.status()).toBe(200);
  expect(synced.status()).toBe(200);
  const before = (await me.json()) as components['schemas']['IdentityMeResponse'];
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: '選擇第二位成員已改名' })).toBeFocused();
  await expect(list).toHaveJSProperty('scrollTop', scrollTop);
  await expect(source).toHaveValue('主教');
  await expect(page.getByLabel('已接續的對象')).toHaveText('第二位成員已改名');
  await expect(other.getByLabel('已接續的對象')).toBeEmpty();
  for (const tab of [page, other]) {
    await expect(tab.getByLabel('目前身分')).toHaveText('GUEST');
    await expect(tab.getByLabel('目前角色')).toHaveText(nickname);
    await checkPolicy(tab);
  }
  await page.reload();
  await expect(page.getByLabel('目前角色')).toHaveText(nickname);
  await visit(other, '/');
  await expect(other.getByRole('banner').getByText(nickname)).toBeVisible();
  await expect(other.getByRole('banner').getByRole('button', { name: '登入' })).toHaveCount(0);
  await verifyPage(other);
  await checkPolicy(other);
  await target.click();
  await expect(page.getByLabel('已接續的對象')).toHaveText('第二位成員');
  // 只計使用者按下的次數。重新整理、其他分頁與接續操作都不能再建立訪客。
  expect(writes).toBe(attempts);
  await verifyPage(page);
  await checkPolicy(page);

  const role = other.getByRole('banner').getByRole('button', { name: new RegExp(nickname) });
  await role.click();
  const current = other.getByRole('button', { name: /初心者 · Lv\. 1 訪客/ });
  await expect(current).toBeVisible();
  await verifyPage(other);
  await other.keyboard.press('Escape');
  await expect(role).toBeFocused();
  await role.click();
  await current.click();
  const mine = other.getByRole('dialog', { name: '我的角色' });
  await verifyPage(other);
  await mine.getByRole('button', { name: /初心者 · Lv\. 1/ }).click();
  const editing = other.getByRole('dialog', { name: '編輯角色' });
  const renamed = nickname + '改';
  await editing.getByLabel('角色名稱').fill(renamed);
  await verifyPage(other);
  await editing.getByRole('button', { name: '儲存' }).click();
  await expect(mine.getByText(renamed)).toBeVisible();
  await mine.getByRole('button', { name: '註冊會員' }).click();
  await expect(other.getByRole('tab', { name: '註冊' })).toHaveAttribute('aria-selected', 'true');
  await other.getByRole('button', { name: '取消' }).click();
  await expect(role).toBeFocused();
  await role.click();
  await other.getByRole('button', { name: '登入／成為會員' }).click();
  await expect(other.getByRole('button', { name: '訪客登入' })).toHaveCount(0);
  await other.getByRole('button', { name: '取消' }).click();
  await expect(role).toBeFocused();
  await role.click();
  await other.getByRole('button', { name: '登入／成為會員' }).click();
  await other.getByRole('tab', { name: '註冊' }).click();
  const first = other.getByRole('dialog', { name: '成為會員' });
  await expect(first.getByLabel('角色名稱')).toHaveCount(0);
  const upgradeAccount = crypto.randomUUID().slice(0, 8);
  await fillCredentials(other, upgradeAccount);
  await first.getByRole('button', { name: '下一步' }).click();
  const upgrade = other.getByRole('dialog', { name: '確認角色資料' });
  await expect(upgrade.getByLabel('角色名稱')).toHaveValue(renamed);
  await expect(upgrade.getByLabel('職業')).toHaveValue('0');
  await expect(upgrade.getByLabel('等級')).toHaveValue('1');
  const confirm = upgrade.getByRole('button', { name: '確認升級' });
  await expect(confirm).toBeDisabled();
  await upgrade.getByLabel('角色名稱').fill('星野凜');
  await upgrade.getByLabel('等級').fill('156');
  const game = crypto.randomUUID().slice(0, 8);
  await upgrade.getByLabel('角色代碼').fill(' ' + game + ' ');
  await expect(confirm).toBeEnabled();
  await verifyPage(other);
  const [after] = await Promise.all([
    submitQuick(other, '確認升級'),
    page.waitForResponse(backend + '/api/v3/me', { timeout: 120_000 }),
  ]);
  expect(before.account.account_name).toBeNull();
  expect(before.character?.player_code).toBeNull();
  expect(after.account.id === before.account.id).toBe(true);
  expect(after.account.account_name === upgradeAccount.toUpperCase()).toBe(true);
  expect(after.character?.id === before.character?.id).toBe(true);
  expect(after.character?.player_code === game.toUpperCase()).toBe(true);
  await expect(page.getByLabel('目前身分')).toHaveText('MEMBER');
  await expect(page.getByLabel('目前角色')).toHaveText('星野凜');
  await expect(other.getByRole('dialog')).toHaveCount(0);
  await expect(other.getByRole('banner').getByText('星野凜')).toBeVisible();
  await expect(other.getByText(/退出訪客身分後/)).toHaveCount(0);
  await checkPolicy(other);
  await checkPolicy(page);
});

// 三種裝置共用本機後端的 IP 額度。只在限流結束後由測試重新點擊，期間表單必須保持停用。
async function submitGuest(page: Page) {
  const url = backend + '/api/v3/guest-sessions';
  const submit = page.getByRole('button', { name: '建立角色' });
  const name = await page.getByLabel('角色名稱').inputValue();
  let sent = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url() === url) sent++;
  });
  for (let attempts = 1; ; attempts++) {
    const [response] = await Promise.all([
      page.waitForResponse((res) => res.url() === url && res.request().method() === 'POST'),
      submit.click(),
    ]);
    expect(sent).toBe(attempts);
    if (response.status() !== 429 || attempts >= 4) {
      expect(response.status()).toBe(201);
      return { response, attempts };
    }
    const seconds = Number(await response.headerValue('retry-after'));
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(10);
    await expect(page.getByText('操作太頻繁，請稍後再試')).toBeVisible();
    await expect(submit).toBeDisabled();
    await expect(submit).toBeEnabled({ timeout: (seconds + 3) * 1000 });
    await expect(page.getByLabel('角色名稱')).toHaveValue(name);
    expect(sent).toBe(attempts);
  }
}

async function fillCredentials(page: Page, accountName: string) {
  const panel = page.getByRole('dialog');
  await panel.getByLabel('登入帳號').fill(' ' + accountName + ' ');
  await panel.getByLabel('PIN', { exact: true }).fill('012345');
}

// 三種裝置共用本機 IP 的登入額度。限流期間只等使用者可再送出，不略過倒數。
async function submitLogin(page: Page, label: string, path: string) {
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: label, exact: true });
  for (let attempt = 0; ; attempt++) {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === backend + '/api/v3/auth' + path && r.request().method() === 'POST',
      ),
      submit.click(),
    ]);
    if (response.status() !== 429 || attempt >= 8) return response;
    const seconds = Number(await response.headerValue('retry-after'));
    expect(seconds).toBeGreaterThan(0);
    await expect(dialog.getByRole('button', { name: /秒後可重試/ })).toBeDisabled();
    await expect(submit).toBeEnabled({ timeout: (seconds + 3) * 1000 });
  }
}

/**
 * 即時連線恢復後也會在背景重讀 `/me`，因此只取指定的寫入成功之後才送出的那一次。
 * 背景重讀可能剛收到標頭就被寫入後的重讀取消，內容讀不到，因此只取完整收到的回應。
 */
async function identityAfter(page: Page, path: string) {
  const url = backend + '/api/v3';
  const later = new Set<Request>();
  let written = false;
  page.on('response', (response) => {
    if (response.url() === url + path && response.request().method() === 'POST' && response.ok())
      written = true;
  });
  page.on('request', (request) => {
    if (written && request.url() === url + '/me') later.add(request);
  });
  const request = await page.waitForEvent('requestfinished', {
    predicate: (finished) => later.has(finished),
    timeout: 120_000,
  });
  const response = await request.response();
  if (!response) throw new Error('GET /me 沒有回應');
  return response;
}

async function submitQuick(page: Page, label: string) {
  const [login, me] = await Promise.all([
    submitLogin(page, label, '/quick-login'),
    identityAfter(page, '/auth/quick-login'),
  ]);
  expect(login.status()).toBe(200);
  expect(await login.headerValue('x-oneshort-session')).toBe('changed');
  const cookie = sessionCookieChecks(
    await login.headerValues('set-cookie'),
    await me.request().headerValue('cookie'),
  );
  expect(cookie.issuedSecurely && cookie.sentSameCookie).toBe(true);
  expect(me.status()).toBe(200);
  const current = (await me.json()) as components['schemas']['IdentityMeResponse'];
  expect(current.account.kind).toBe('MEMBER');
  return current;
}

async function openQuick(page: Page) {
  expect(frontend).toBe('https://localhost:3000');
  expect(backend).toBe('https://localhost:8080');
  await visit(page, '/');
  expect(new URL(page.url()).origin).toBe(frontend);
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('button', { name: '設定' })).toHaveText('設定');
  await banner.getByRole('button', { name: '登入' }).click();
  await expect(page.getByRole('dialog', { name: '快速登入' })).toBeVisible();
  await expect(page.getByRole('tab', { name: '登入' })).toHaveAttribute('aria-selected', 'true');
}

test('@session @identity 明確選擇註冊，在另一個瀏覽器環境用帳號登入同一會員', async ({
  browser,
  page,
  context,
}) => {
  test.setTimeout(150_000);
  const accountName = 'maple' + crypto.randomUUID().slice(0, 8);
  const player = crypto.randomUUID().slice(0, 8);
  await openQuick(page);
  await verifyPage(page);
  const panel = page.getByRole('dialog');
  expect((await panel.boundingBox())?.height).toBe(558);
  const bounds = await panel.getByRole('button', { name: '登入', exact: true }).boundingBox();
  const cancel = await panel.getByRole('button', { name: '取消' }).boundingBox();
  const discord = await panel.getByRole('button', { name: '使用 Discord 登入' }).boundingBox();
  const guest = await panel.getByRole('button', { name: '訪客登入' }).boundingBox();
  expect(bounds?.width).toBe(cancel?.width);
  expect((bounds?.width ?? 0) * 2 + 10).toBe(discord?.width);
  expect(guest?.width).toBe(discord?.width);
  expect(guest?.y).toBe((discord?.y ?? 0) + 64);
  expect(discord?.x).toBe(cancel?.x);
  expect(
    await panel
      .getByRole('button', { name: '使用 Discord 登入' })
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe('rgb(88, 101, 242)');
  await expect(panel.getByRole('button', { name: '使用 Discord 登入' }).locator('svg')).toHaveCount(
    1,
  );
  const login = page.getByRole('tab', { name: '登入' });
  await login.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: '註冊' })).toBeFocused();
  await fillCredentials(page, accountName);
  await expect(panel.getByLabel(/角色名稱|角色代碼|職業|等級/)).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /使用 Discord 登入|訪客登入/ })).toHaveCount(0);
  expect((await panel.boundingBox())?.height).toBe(406);
  await verifyPage(page);
  const registered = await submitQuick(page, '建立會員');
  expect(registered.account.account_name === accountName.toUpperCase()).toBe(true);
  expect(registered.character).toBeNull();
  await expect(page.getByRole('dialog', { name: '建立角色' })).toBeVisible();
  await expect(panel.getByLabel('PIN')).toHaveCount(0);
  await panel.getByRole('button', { name: '取消' }).click();
  await page.reload();
  const header = page.getByRole('banner').getByRole('button', { name: '會員' });
  await expect(header).toBeVisible();
  await expect(panel).toHaveCount(0);
  await header.click();
  await page.getByRole('button', { name: '建立角色' }).click();
  const name = page.getByLabel('角色名稱');
  await name.fill('青嵐');
  await name.press('Tab');
  await expect(page.getByLabel('角色代碼')).toBeFocused();
  await panel.getByLabel('職業').selectOption({ label: '主教' });
  await panel.getByLabel('等級').fill('156');
  const create = panel.getByRole('button', { name: '建立角色' });
  await expect(create).toBeDisabled();
  await page.getByLabel('角色代碼').fill(player);
  await expect(create).toBeEnabled();
  await verifyPage(page);
  expect((await page.getByRole('dialog').boundingBox())?.height).toBe(426);
  const size = page.viewportSize();
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(create).toBeInViewport();
    expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  if (size) await page.setViewportSize(size);
  await context.setOffline(true);
  await expect(create).toBeDisabled();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('離線');
  await context.setOffline(false);
  await expect(create).toBeEnabled();
  const characters = backend + '/api/v3/me/characters';
  const [created, confirmed] = await Promise.all([
    page.waitForResponse((r) => r.url() === characters && r.request().method() === 'POST'),
    identityAfter(page, '/me/characters'),
    page.waitForResponse((r) => r.url() === characters && r.request().method() === 'GET'),
    create.click(),
  ]);
  expect(created.status()).toBe(201);
  expect((await created.request().headerValue('idempotency-key')) !== null).toBe(true);
  expect(created.request().postDataJSON()).toEqual({
    name: '青嵐',
    player_code: player.toUpperCase(),
    job_class_id: 232,
    level: 156,
  });
  const account = (await confirmed.json()) as components['schemas']['IdentityMeResponse'];
  expect(account.account.id === registered.account.id).toBe(true);
  const roles = page.getByRole('dialog', { name: '角色清單' });
  await expect(roles.getByText(accountName.toUpperCase())).toHaveCount(0);
  await expect(roles.getByText('主角色')).toBeVisible();
  await expect(roles.getByText('目前角色')).toBeVisible();
  await expect(roles.getByText('#' + player.toUpperCase())).toBeVisible();
  await verifyPage(page);
  await roles.getByRole('button', { name: '完成' }).click();
  expect(account.character?.player_code === player.toUpperCase()).toBe(true);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await checkPolicy(page);

  const fresh = await browser.newContext({ baseURL: frontend, viewport: size });
  try {
    const next = await fresh.newPage();
    await watchPolicy({ page: next });
    await openQuick(next);
    await fillCredentials(next, accountName.toUpperCase());
    const loggedIn = await submitQuick(next, '登入');
    expect(loggedIn.account.id === account.account.id).toBe(true);
    expect(loggedIn.account.account_name === accountName.toUpperCase()).toBe(true);
    expect(loggedIn.character?.id === account.character?.id).toBe(true);
    // 選單開啟後，目前角色那一列也含有同樣的名稱。
    const trigger = next.getByRole('button', { name: /青嵐/ }).first();
    await expect(next.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toBeVisible();
    expect(await trigger.boundingBox()).toMatchObject({ y: 8, width: 170, height: 44 });
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 568, height: 320 },
    ]) {
      await next.setViewportSize(viewport);
      await verifyPage(next);
      const codeLabel = trigger.getByText('#' + player.toUpperCase());
      expect((await codeLabel.boundingBox())?.width).toBeGreaterThanOrEqual(95);
    }
    if (size) await next.setViewportSize(size);
    await trigger.click();
    const panelId = await trigger.getAttribute('aria-controls');
    const menu = next.locator('[id="' + String(panelId) + '"]');
    await expect(menu.getByRole('status')).toHaveCount(0);
    expect(await menu.boundingBox()).toMatchObject({ y: 64, width: 280, height: 354 });
    await expect(next.getByText('目前', { exact: true })).toBeVisible();
    expect(await menu.getByText('目前', { exact: true }).locator('..').boundingBox()).toMatchObject(
      {
        width: 260,
        height: 60,
      },
    );
    await expect(next.getByRole('button', { name: '新增角色' })).toBeEnabled();
    await expect(next.getByRole('button', { name: '綁定 Discord' })).toBeEnabled();
    await expect(next.getByRole('banner').getByText('#' + player.toUpperCase())).toHaveCount(2);
    await expect(next.getByText(accountName.toUpperCase())).toHaveCount(0);
    await verifyPage(next);
    await next.getByRole('button', { name: '設定' }).click();
    await expect(next.getByRole('dialog', { name: '設定' })).toBeVisible();
    expect((await next.getByRole('dialog').boundingBox())?.height).toBe(492);
    await next.getByRole('button', { name: '關閉' }).click();
    await expect(trigger).toBeFocused();
    const other = await fresh.newPage();
    await visit(other, '/');
    await expect(other.getByRole('button', { name: /青嵐/ })).toBeVisible();
    await trigger.click();
    await next.getByRole('button', { name: '登出' }).click();
    for (const tab of [next, other]) {
      await expect(tab.getByRole('banner').getByRole('button', { name: '登入' })).toBeVisible();
      // 左側的線上成員是公開名單，等後端更新才會移除已登出的角色。
      await expect(tab.locator('header, main, aside').getByText('青嵐')).toHaveCount(0);
      await expect(tab.getByRole('dialog')).toHaveCount(0);
    }
    await checkPolicy(next);
  } finally {
    await fresh.close();
  }
});

test('@session @identity 原目標註冊建角後，清單確認新角色才接續改名的對象', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  expect(frontend).toBe('https://localhost:3000');
  expect(backend).toBe('https://localhost:8080');
  const other = await context.newPage();
  await watchPolicy({ page: other });
  for (const tab of [other, page]) {
    await visit(tab, '/e2e/guest.html');
    expect(new URL(tab.url()).origin).toBe(frontend);
    await expect(tab.getByLabel('目前身分')).toHaveText('未登入');
  }
  const source = page.getByLabel('篩選條件');
  await source.fill('主教');
  const list = page.getByRole('region', { name: '成員清單' });
  const scrollTop = await list.evaluate((element) => {
    element.scrollTop = 180;
    return element.scrollTop;
  });
  expect(scrollTop).toBeGreaterThan(0);
  await page.getByRole('button', { name: '選擇第二位成員' }).click();
  await page.getByRole('tab', { name: '註冊' }).click();
  await fillCredentials(page, crypto.randomUUID().slice(0, 8));
  const member = await submitQuick(page, '建立會員');
  expect(member.character).toBeNull();
  const panel = page.getByRole('dialog', { name: '建立角色' });
  const player = crypto.randomUUID().slice(0, 8);
  await panel.getByLabel('角色名稱').fill('雨音');
  await panel.getByLabel('角色代碼').fill(player);
  await panel.getByLabel('職業').selectOption({ label: '主教' });
  await panel.getByLabel('等級').fill('156');
  const resumed = page.getByLabel('已接續的對象');
  await expect(resumed).toBeEmpty();

  // 只延後清單請求，建角與讀取都使用實際後端。
  let release: (() => void) | undefined;
  const available = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(backend + '/api/v3/me/characters', async (route) => {
    if (route.request().method() === 'GET') await available;
    await route.continue();
  });
  const roles = page.getByRole('dialog', { name: '角色清單' });
  const done = roles.getByRole('button', { name: '完成' });
  try {
    await panel.getByRole('button', { name: '建立角色' }).click();
    await expect(roles).toBeVisible();
    await expect(done).toBeDisabled();
    await expect(resumed).toBeEmpty();
    await other.getByRole('button', { name: '更新測試名單' }).click();
    await expect(page.getByText('選擇第二位成員已改名')).toBeAttached();
  } finally {
    release?.();
  }
  await expect(roles.getByText('#' + player.toUpperCase())).toBeVisible();
  await expect(done).toBeEnabled();
  await expect(resumed).toBeEmpty();
  await done.click();
  await expect(roles).toHaveCount(0);
  await expect(resumed).toHaveText('第二位成員已改名');
  await expect(other.getByLabel('已接續的對象')).toBeEmpty();
  await expect(page.getByRole('button', { name: '選擇第二位成員已改名' })).toBeFocused();
  await expect(list).toHaveJSProperty('scrollTop', scrollTop);
  await expect(source).toHaveValue('主教');
  await verifyPage(page);
  await checkPolicy(page);
  await checkPolicy(other);
});

const callbackApi = backend + '/api/v3/auth/discord/callback';

/** 授權網址取自實際後端。不連線到 Discord，由瀏覽器直接帶著指定參數返回。 */
async function returnFromDiscord(page: Page, params: Record<string, string>) {
  await page.route('https://discord.com/**', async (route) => {
    const authorize = new URL(route.request().url());
    const target = new URL(authorize.searchParams.get('redirect_uri') ?? '');
    expect(target.href).toBe(frontend + '/auth/discord/callback');
    const state = authorize.searchParams.get('state');
    expect(state).toBeTruthy();
    target.search = new URLSearchParams({ ...params, state: state ?? '' }).toString();
    // WebKit 不接受以攔截的回應轉址，改由頁面本身前往。
    await route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(target.href)})</script>`,
    });
  });
}

/** 回呼與快速登入共用每分鐘 5 次的 IP 額度，三種裝置的案例共用，因此不直接呼叫後端。 */
async function rejectCallback(page: Page, status: number, code: string) {
  await page.route(callbackApi + '?*', async (route) => {
    await route.fulfill({
      status,
      contentType: 'application/problem+json',
      headers: {
        'access-control-allow-origin': frontend,
        'access-control-allow-credentials': 'true',
      },
      json: { type: 'about:blank', title: '登入失敗', status, code, detail: '' },
    });
  });
}

test('@session @identity 取消 Discord 授權直接回原頁，登入失敗時說明原因後可返回', async ({
  page,
}) => {
  await visit(page, '/?from=discord');
  const login = page.getByRole('banner').getByRole('button', { name: '登入' });
  const start = page.getByRole('button', { name: '使用 Discord 登入' });
  const home = frontend + '/?from=discord';

  await returnFromDiscord(page, { error: 'access_denied' });
  await login.click();
  await start.click();
  await expect(page).toHaveURL(home);
  await expect(login).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await returnFromDiscord(page, { code: 'one-time-code' });
  await rejectCallback(page, 503, 'IDENTITY_DISCORD_UNAVAILABLE');
  await login.click();
  await start.click();
  const failed = page.getByRole('dialog', { name: '快速登入' });
  await expect(failed.getByRole('alert')).toHaveText('Discord 暫時無法使用，請稍後再試。');
  await expect(page).toHaveURL(frontend + '/auth/login?returnTo=%2F%3Ffrom%3Ddiscord');
  await verifyPage(page);
  // 失敗原因只顯示一次，返回位置仍保留。
  await page.reload();
  await expect(failed.getByRole('button', { name: '取消' })).toBeVisible();
  await expect(failed.getByRole('alert')).toHaveCount(0);
  await failed.getByRole('button', { name: '取消' }).click();
  await expect(page).toHaveURL(home);
  await checkPolicy(page);
});

test('@session @identity Discord 登入後清掉網址參數並回原頁，會員授權或登出失敗仍保持登入', async ({
  page,
}) => {
  await visit(page, '/?from=discord');
  const home = frontend + '/?from=discord';
  await returnFromDiscord(page, { code: 'one-time-code' });

  // 後端換取 Discord 身分需要外部服務。改由測試身分端點核發真正的 session，前端流程不變。
  let release: (() => void) | undefined;
  const answered = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(callbackApi + '?*', async (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('code')).toBe('one-time-code');
    await answered;
    await route.continue({
      url: backend + '/api/v3/dev/sessions',
      method: 'POST',
      headers: { ...route.request().headers(), 'content-type': 'application/json' },
      postData: JSON.stringify({ account_name: crypto.randomUUID().slice(0, 8), name: '星野凜' }),
    });
  });
  await page.getByRole('banner').getByRole('button', { name: '登入' }).click();
  await page.getByRole('button', { name: '使用 Discord 登入' }).click();
  await expect(page.getByText('正在完成 Discord 登入…')).toBeVisible();
  await expect(page).toHaveURL(frontend + '/auth/discord/callback');
  await verifyPage(page);
  release?.();
  await expect(page).toHaveURL(home);
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain(
    'one-time-code',
  );
  await page.unroute(callbackApi + '?*');

  // 已是會員時授權失效，只說明原因，身分不變。
  await rejectCallback(page, 400, 'IDENTITY_OAUTH_STATE_INVALID');
  await page.goto(frontend + '/auth/discord/callback?code=used-code&state=missing');
  const rejected = page.getByRole('dialog', { name: '登入失敗' });
  await expect(rejected.getByRole('alert')).toHaveText('Discord 登入失敗，請再試一次。');
  await verifyPage(page);
  await rejected.getByRole('button', { name: '返回' }).click();
  await expect(page).toHaveURL(frontend + '/');
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 矮螢幕的選單需要捲動，登出失敗的訊息仍須完整可見。
  await page.setViewportSize({ width: 568, height: 320 });
  await page.route(backend + '/api/v3/auth/logout', (route) => route.abort());
  await page
    .getByRole('banner')
    .getByRole('button', { name: /星野凜/ })
    .click();
  await page.getByRole('button', { name: '登出' }).click();
  await expect(page.getByRole('alert')).toHaveText('登出失敗，請再試一次。');
  await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 });
  await checkPolicy(page);
});

test('@session @identity 訪客使用新的 Discord 時確認角色資料，取消仍保有訪客身分', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await visit(page, '/');
  await page.getByRole('banner').getByRole('button', { name: '登入' }).click();
  await page.getByRole('button', { name: '訪客登入' }).click();
  const nickname = '名稱長度上限共二十個字' + crypto.randomUUID().slice(0, 9);
  await page.getByLabel('角色名稱').fill(nickname);
  await page.getByRole('dialog').getByLabel('職業').selectOption({ label: '主教' });
  await page.getByRole('dialog').getByLabel('等級').fill('156');
  const { response } = await submitGuest(page);
  const guest = (await response.json()) as components['schemas']['IdentityGuestSessionResponse'];
  const role = page.getByRole('banner').getByRole('button', { name: new RegExp(nickname) });
  await expect(role).toBeVisible();

  await returnFromDiscord(page, { code: 'one-time-code' });
  await page.route(callbackApi + '?*', async (route) => {
    await route.fulfill({
      status: 202,
      headers: {
        'access-control-allow-origin': frontend,
        'access-control-allow-credentials': 'true',
      },
      json: {
        ...guest,
        guest_ended: null,
        upgrade_id: crypto.randomUUID(),
        upgrade_expires_at: new Date(Date.now() + 300_000).toISOString(),
      } satisfies components['schemas']['IdentityDiscordLoginResponse'],
    });
  });
  await role.click();
  await expect(page.getByText('訪客', { exact: true }).last()).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: '登入／成為會員' }).click();
  await page.getByRole('button', { name: '使用 Discord 登入' }).click();
  const remind = page.getByRole('dialog', { name: '使用 Discord 登入？' });
  await expect(remind).toContainText('訪客資料也不會保留');
  await verifyPage(page);
  await remind.getByRole('button', { name: '前往 Discord' }).click();
  const upgrade = page.getByRole('dialog', { name: '確認角色資料' });
  await expect(upgrade.getByLabel('角色名稱')).toHaveValue(nickname);
  await expect(upgrade.getByLabel('職業')).toHaveValue('232');
  await expect(upgrade.getByLabel('等級')).toHaveValue('156');
  await verifyPage(page);

  // 這筆授權不存在，後端會以授權過期拒絕，並保留訪客。
  await upgrade.getByLabel('角色代碼').fill(crypto.randomUUID().slice(0, 8));
  expect((await submitLogin(page, '確認升級', '/discord/upgrade')).status()).toBe(400);
  const expired = page.getByRole('dialog', { name: 'Discord 授權已過期' });
  await expect(expired.getByRole('button', { name: '重新授權' })).toBeEnabled();
  await verifyPage(page);
  await expired.getByRole('button', { name: '取消' }).click();
  await expect(page).toHaveURL(frontend + '/');
  await expect(role).toBeVisible();
  await checkPolicy(page);
});

/** 測試身分端點核發真正的會員 session，不占用三種裝置共用的登入額度。PIN 為後端固定的測試值。 */
async function signInMember(page: Page, name: string) {
  const accountName = crypto.randomUUID().slice(0, 8).toUpperCase();
  const response = await page.request.post(backend + '/api/v3/dev/sessions', {
    headers: { origin: frontend },
    data: { account_name: accountName, name },
  });
  expect(response.status()).toBe(200);
  await visit(page, '/');
  await expect(page.getByRole('banner').getByText(name)).toBeVisible();
  return { accountName, pin: '1234' };
}

async function expectSessionBusy(page: Page, label: string, path: string) {
  const other = await page.context().newPage();
  await visit(other, '/e2e/session.html');
  let writes = 0;
  page.on('request', (request) => {
    if (request.url() === backend + '/api/v3' + path) writes++;
  });
  const panel = page.getByRole('dialog');
  const submit = panel.getByRole('button', { name: label, exact: true });
  const busy = panel.getByText('其他分頁正在處理操作，請稍後再試。');
  try {
    // 模擬另一個分頁尚未完成的身分變更，關閉該分頁才釋放鎖。
    await other.evaluate(() => {
      void navigator.locks.request(
        'oneshort-session',
        () =>
          new Promise<void>((resolve) => {
            window.addEventListener(
              'pagehide',
              () => {
                resolve();
              },
              { once: true },
            );
          }),
      );
    });
    await expect
      .poll(() =>
        page.evaluate(async () =>
          (await navigator.locks.query()).held?.some((lock) => lock.name === 'oneshort-session'),
        ),
      )
      .toBe(true);
    await submit.click();
    await expect(busy).toBeVisible();
    await expect(submit).toBeEnabled();
    expect(
      await page.evaluate(async () =>
        (await navigator.locks.query()).pending?.some((lock) => lock.name === 'oneshort-session'),
      ),
    ).toBe(false);
    expect(writes).toBe(0);
  } finally {
    await other.close();
  }
  await page.evaluate(() => navigator.locks.request('oneshort-session', () => undefined));
  await expect(busy).toBeVisible();
  expect(writes).toBe(0);
  await checkPolicy(page);
}

test('@session @identity @session-lock 其他分頁變更身分時，不排隊送出 PIN 變更', async ({
  page,
}) => {
  expect(frontend).toBe('https://localhost:3000');
  expect(backend).toBe('https://localhost:8080');
  await visit(page, '/e2e/session.html');
  expect(new URL(page.url()).origin).toBe(frontend);
  const { pin } = await signInMember(page, '星野凜');
  await page.getByRole('banner').getByText('星野凜').click();
  await page.getByRole('button', { name: '變更 PIN' }).click();
  const change = page.getByRole('dialog', { name: '變更 PIN' });
  await change.getByLabel('目前的 PIN').fill(pin);
  await change.getByLabel('新的 PIN').fill('012345');
  await expectSessionBusy(page, '變更', '/me/pin');
});

test('@session @identity @session-lock 其他分頁建立訪客時，不排隊送出匿名快速登入', async ({
  page,
}) => {
  await openQuick(page);
  await fillCredentials(page, 'maple' + crypto.randomUUID().slice(0, 8));
  await expectSessionBusy(page, '登入', '/auth/quick-login');
});

test('@session @identity 會員新增、切換、編輯、停用、啟用與刪除角色', async ({ page }) => {
  test.setTimeout(90_000);
  await signInMember(page, '星野凜');
  const banner = page.getByRole('banner');
  const dialog = page.getByRole('dialog');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await banner.getByText('星野凜').click();
  await button('新增角色').click();
  await dialog.getByLabel('角色名稱').fill('青嵐');
  await dialog.getByLabel('角色代碼').fill(crypto.randomUUID().slice(0, 8));
  await dialog.getByLabel('職業').selectOption({ label: '主教' });
  await dialog.getByLabel('等級').fill('178');
  await verifyPage(page);
  await dialog.getByRole('button', { name: '新增' }).click();

  // 新增後展開選單，目前角色不變。切換後選單留在畫面上，重新整理仍是新角色。
  await expect(button('切換青嵐')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await verifyPage(page);
  await button('切換青嵐').click();
  await expect(button('切換星野凜')).toBeVisible();
  await expect(banner.getByRole('button', { name: /會員.*青嵐/ })).toBeVisible();
  await page.reload();
  const trigger = banner.getByRole('button', { name: /會員.*青嵐/ });
  await trigger.click();

  await button(/^編輯 星野凜/).click();
  await dialog.getByLabel('角色名稱').fill('星野凜改');
  await verifyPage(page);
  await dialog.getByRole('button', { name: '儲存' }).click();
  await button(/^編輯 星野凜改/).click();
  await dialog.getByRole('button', { name: '停用角色' }).click();
  await expect(button('啟用星野凜改')).toBeVisible();
  await verifyPage(page);

  // 只剩一個啟用角色時先說明後果，停用後沒有目前角色，啟用就直接使用。
  await button(/^編輯 青嵐/).click();
  await dialog.getByRole('button', { name: '停用角色' }).click();
  await expect(page.getByRole('dialog', { name: '停用青嵐？' })).toContainText('離開所有私訊');
  await verifyPage(page);
  await dialog.getByRole('button', { name: '停用角色' }).click();
  await expect(button('啟用青嵐')).toBeVisible();
  await expect(banner.getByRole('button', { name: '會員', exact: true })).toBeVisible();
  await button('啟用青嵐').click();
  await expect(trigger).toBeVisible();

  await button(/^編輯 星野凜改/).click();
  await dialog.getByRole('button', { name: '刪除角色' }).click();
  await expect(page.getByRole('dialog', { name: '刪除星野凜改？' })).toContainText('無法復原');
  await verifyPage(page);
  await dialog.getByRole('button', { name: '刪除角色' }).click();
  await expect(button('新增角色')).toBeVisible();
  await expect(page.getByText('星野凜改')).toHaveCount(0);
  await expect(trigger).toBeVisible();
  await checkPolicy(page);
});

test('@session @identity 變更 PIN 後所有分頁登出，以新的 PIN 重新登入同一會員', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  const { accountName, pin } = await signInMember(page, '星野凜');
  const other = await context.newPage();
  await visit(other, '/');
  await expect(other.getByRole('banner').getByText('星野凜')).toBeVisible();
  await page.getByRole('banner').getByText('星野凜').click();
  await page.getByRole('button', { name: '變更 PIN' }).click();
  const change = page.getByRole('dialog', { name: '變更 PIN' });
  await change.getByLabel('目前的 PIN').fill(pin);
  await change.getByLabel('新的 PIN').fill('012345');
  await verifyPage(page);
  const [response] = await Promise.all([
    page.waitForResponse((res) => res.url() === backend + '/api/v3/me/pin'),
    change.getByRole('button', { name: '變更' }).click(),
  ]);
  expect(response.status()).toBe(204);
  const login = page.getByRole('dialog', { name: '快速登入' });
  await expect(login.getByRole('status')).toHaveText('PIN 已變更，請用新的 PIN 登入。');
  await expect(login.getByLabel('登入帳號')).toHaveValue(accountName);
  await expect(login.getByLabel('PIN')).toHaveValue('');
  await verifyPage(page);
  await expect(other.getByRole('banner').getByRole('button', { name: '登入' })).toBeVisible();
  await expect(other.getByRole('dialog')).toHaveCount(0);
  await fillCredentials(page, accountName);
  const member = await submitQuick(page, '登入');
  expect(member.account.account_name).toBe(accountName);
  for (const tab of [page, other]) {
    await expect(tab.getByRole('banner').getByText('星野凜')).toBeVisible();
    await expect(tab.getByRole('dialog')).toHaveCount(0);
    await checkPolicy(tab);
  }
});

test('@session @identity 綁定 Discord 時取消直接回原頁，已綁定其他帳號時說明原因並維持會員', async ({
  page,
}) => {
  await signInMember(page, '星野凜');
  await visit(page, '/?from=discord');
  const home = frontend + '/?from=discord';
  const name = page.getByRole('banner').getByText('星野凜');
  const link = page.getByRole('button', { name: '綁定 Discord' });

  await returnFromDiscord(page, { error: 'access_denied' });
  await name.click();
  // 出發前後的網址相同，要先等到離開原頁，才能確認是從 Discord 返回。
  await Promise.all([page.waitForURL(/\/auth\/discord\/callback/), link.click()]);
  await expect(page).toHaveURL(home);
  await expect(name).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(link).toHaveCount(0);

  // 後端完成綁定需要向 Discord 換取身分。改由測試回覆綁定結果，授權網址仍取自實際後端。
  const identity = backend + '/api/v3/me/identities/discord';
  await returnFromDiscord(page, { code: 'one-time-code' });
  await page.route(identity, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    expect((route.request().postDataJSON() as { code: string }).code).toBe('one-time-code');
    return route.fulfill({
      status: 409,
      contentType: 'application/problem+json',
      headers: {
        'access-control-allow-origin': frontend,
        'access-control-allow-credentials': 'true',
      },
      json: {
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        code: 'IDENTITY_DISCORD_TAKEN',
        detail: '',
      },
    });
  });
  await name.click();
  await link.click();
  const refused = page.getByRole('dialog', { name: '無法綁定 Discord' });
  await expect(refused).toContainText('這個 Discord 已綁定其他帳號，請先到原帳號解除綁定。');
  await expect(page).toHaveURL(home);
  await verifyPage(page);
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain(
    'one-time-code',
  );
  await refused.getByRole('button', { name: '返回' }).click();
  await expect(name).toBeVisible();
  await checkPolicy(page);
});
