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
