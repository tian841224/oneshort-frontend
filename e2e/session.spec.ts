import { test, expect } from '@playwright/test';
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
  await page.getByRole('button', { name: /訪客體驗/ }).click();
  const dialog = page.getByRole('dialog', { name: '建立角色' });
  const name = dialog.getByLabel('角色名稱');
  await name.fill('雨音');
  await dialog.getByLabel('職業').selectOption({ label: '初心者' });
  await dialog.getByLabel('等級').fill('200');
  const submit = dialog.getByRole('button', { name: '建立角色' });
  await expect(submit).toBeEnabled();
  await verifyPage(page);
  expect((await dialog.boundingBox())?.height).toBe(448);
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

test('@smoke @session @identity 第一次操作才建立訪客，其他分頁與重新整理後讀回同一角色', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  expect(backend).toBe('https://localhost:8080');
  expect(frontend).toBe('https://localhost:3000');
  let writes = 0;
  let catalogs = 0;
  context.on('request', (request) => {
    if (request.method() === 'POST' && request.url() === backend + '/api/v3/guest-sessions')
      writes++;
    if (request.method() === 'GET' && request.url() === backend + '/api/v3/catalog/job-classes')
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
  await expect(page.getByRole('dialog', { name: '選擇加入方式' })).toBeVisible();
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
  const choice = page.getByRole('dialog', { name: '選擇加入方式' });
  await expect(choice).toBeVisible();
  await expect(choice.getByRole('button', { name: /使用 Discord 登入/ })).toBeDisabled();
  await expect(choice.getByRole('button', { name: /快速登入/ })).toBeDisabled();
  await verifyPage(page);
  await page.getByRole('button', { name: '取消' }).click();
  await expect(target).toBeFocused();
  await expect(list).toHaveJSProperty('scrollTop', scrollTop);
  await expect(source).toHaveValue('主教');
  await expect(page.getByLabel('已接續的對象')).toBeEmpty();
  expect(writes).toBe(0);
  expect(catalogs).toBe(0);
  await target.click();
  await page.getByRole('button', { name: '訪客體驗' }).click();
  const dialog = page.getByRole('dialog', { name: '建立角色' });
  await expect(dialog).toBeVisible();
  await expect(choice).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: '建立角色' })).toBeFocused();
  await expect(dialog.getByLabel(/代碼|PIN/)).toHaveCount(0);
  const bounds = await dialog.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(bounds?.width).toBe(Math.min(470, width - 26));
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
  let attempts = 0;
  // 三種裝置共用本機後端的 IP 額度。只在限流結束後由測試重新點擊，期間表單必須保持停用。
  async function submitGuest() {
    const submit = page.getByRole('button', { name: '建立角色' });
    for (;;) {
      attempts++;
      const [created] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url() === backend + '/api/v3/guest-sessions' && res.request().method() === 'POST',
        ),
        submit.click(),
      ]);
      if (created.status() !== 429 || attempts >= 4) {
        expect(created.status()).toBe(201);
        return created;
      }
      const seconds = Number(await created.headerValue('retry-after'));
      expect(seconds).toBeGreaterThan(0);
      expect(seconds).toBeLessThanOrEqual(10);
      await expect(page.getByText('操作太頻繁，請稍後再試')).toBeVisible();
      await expect(submit).toBeDisabled();
      await expect(submit).toBeEnabled({ timeout: (seconds + 3) * 1000 });
      await expect(page.getByLabel('角色名稱')).toHaveValue(' ' + nickname + ' ');
      expect(writes).toBe(attempts);
    }
  }
  const [created, me, synced] = await Promise.all([
    submitGuest(),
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
  expect(writes).toBe(attempts);
  await verifyPage(page);
  await checkPolicy(page);
});
