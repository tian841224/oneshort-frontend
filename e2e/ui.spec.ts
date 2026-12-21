import { AxeBuilder } from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { localConnection } from '../scripts/local-https';
import { cumulativeLayoutShift, readHomeMetrics } from './home-metrics';
import { sessionCookieChecks } from './session-cookie';

const { frontend, backend } = localConnection(process.env);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      document.documentElement.dataset.cspViolation = event.effectiveDirective;
    });
    new MutationObserver((records) => {
      if (records.some((r) => Array.from(r.addedNodes).some((n) => n.nodeName === 'STYLE'))) {
        document.documentElement.dataset.insertedStyle = 'true';
      }
    }).observe(document, { childList: true, subtree: true });
  });
});

async function visit(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.headers()['content-security-policy']).toContain("style-src 'self';");
}

async function verifyPage(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const result = await new AxeBuilder({ page }).analyze();
  expect(
    result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
}

async function checkPolicy(page: Page) {
  expect(await page.locator('html').getAttribute('data-csp-violation')).toBeNull();
  expect(await page.locator('html').getAttribute('data-inserted-style')).toBeNull();
}

async function openTheme(page: Page) {
  await page.getByRole('button', { name: '設定' }).click();
  await page.getByRole('button', { name: '主題' }).click();
  const dialog = page.getByRole('dialog', { name: '主題' });
  await expect(dialog).toBeVisible();
  const viewport = page.viewportSize();
  expect((await dialog.boundingBox())?.width).toBe(Math.min(520, (viewport?.width ?? 0) - 32));
}

test('@smoke @catalog 匿名跨來源讀取職業、地圖與副本／BOSS 主檔', async ({ page }) => {
  const responses = ['job-classes', 'maps', 'raid-targets'].map((resource) =>
    page.waitForResponse(backend + '/api/v3/catalog/' + resource),
  );
  await visit(page, '/e2e/catalog.html');
  for (const response of await Promise.all(responses)) {
    expect(response.status()).toBe(200);
    expect(await response.request().headerValue('origin')).toBe(frontend);
    expect(await response.headerValue('access-control-allow-origin')).toBe(frontend);
  }
  await expect(page.getByLabel('職業')).toHaveText('初心者');
  await expect(page.getByLabel('地圖')).toHaveText('大菇菇');
  await expect(page.getByLabel('BOSS')).toHaveText('拉圖斯');
  await expect(page.getByLabel('組隊任務')).toHaveText('月妙組隊任務');
  await verifyPage(page);
  await checkPolicy(page);
});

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

test('@performance 首頁載入 Noto Sans TC 後的 LCP 與 CLS', async ({
  page,
  browserName,
}, testInfo) => {
  await visit(page, '/');
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
  await verifyPage(page);
  const { weights, lcpMs, shifts } = await page.evaluate(readHomeMetrics);
  const cls = shifts === null ? null : cumulativeLayoutShift(shifts);
  console.log(testInfo.project.name, { weights, lcpMs, cls });
  expect(weights).toEqual(expect.arrayContaining(['400', '700']));
  if (browserName === 'chromium' || lcpMs !== null) {
    expect(lcpMs).toBeGreaterThan(0);
    expect(lcpMs).toBeLessThanOrEqual(2500);
  }
  if (browserName === 'chromium' || cls !== null) expect(cls).toBeLessThanOrEqual(0.1);
  await checkPolicy(page);
});

test('@smoke 外框、主題預覽、還原與重新載入', async ({ page, isMobile }) => {
  await visit(page, '/');
  const aside = page.getByRole('complementary', { name: '社群' });
  await expect(aside).toBeVisible({ visible: !isMobile });
  if (isMobile) {
    await page.getByRole('button', { name: '聊天' }).click();
    await expect(aside).toBeVisible();
    const room = page.getByRole('button', { name: '房間' });
    await page.setViewportSize({ width: 1024, height: 844 });
    await expect(room).toHaveAttribute('aria-current', 'page');
    await page.setViewportSize({ width: 1023, height: 844 });
    await expect(page.getByRole('button', { name: '聊天' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await room.click();
  } else {
    expect((await aside.boundingBox())?.width).toBe(392);
  }
  await verifyPage(page);
  await openTheme(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: '預設' })).toBeFocused();
  await expect(page.locator('label:focus-within')).toHaveCSS('outline-style', 'solid');
  for (const name of ['星夜藍紫', '弓箭手村', '魔法森林', '天空之城', '預設']) {
    const option = page.getByRole('radio', { name });
    await option.check();
    await expect(option).toBeChecked();
    await verifyPage(page);
  }
  await page.getByRole('radio', { name: '天空之城' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'orbis');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '設定' })).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'default');
  await openTheme(page);
  await page.getByRole('radio', { name: '星夜藍紫' }).check();
  await page.getByRole('button', { name: '儲存' }).click();
  await checkPolicy(page);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await checkPolicy(page);
});

test('離線不丟失預覽，恢復連線後可以儲存', async ({ page, context }) => {
  await visit(page, '/');
  await openTheme(page);
  const option = page.getByRole('radio', { name: '魔法森林' });
  await option.check();
  await context.setOffline(true);
  await expect(page.getByRole('button', { name: '儲存' })).toBeDisabled();
  await expect(option).toBeChecked();
  await page.getByRole('button', { name: '取消' }).click();
  await expect(page.getByRole('status')).toContainText('目前離線');
  await verifyPage(page);
  await context.setOffline(false);
  await expect(page.getByRole('status')).toHaveCount(0);
  await openTheme(page);
  await expect(page.getByRole('button', { name: '儲存' })).toBeEnabled();
  await checkPolicy(page);
});

test('未知路徑顯示 404 並能回大廳', async ({ page }) => {
  await visit(page, '/missing');
  await expect(page.getByRole('heading', { name: '找不到這個頁面' })).toBeVisible();
  await verifyPage(page);
  await page.getByRole('link', { name: '回到大廳' }).click();
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
  await checkPolicy(page);
});

test('路由載入失敗時可重新載入同一頁', async ({ page }) => {
  const chunk = '**/assets/routes-*.js';
  await page.route(chunk, async (route) => {
    await route.abort();
  });
  await visit(page, '/');
  await expect(page.getByRole('heading', { name: '頁面發生錯誤' })).toBeVisible();
  await verifyPage(page);
  await checkPolicy(page);
  await page.unroute(chunk);
  await page.getByRole('button', { name: '重新載入' }).click();
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
});

test('單層抽屜和多步驟視窗隨寬度切換，關閉歸還焦點', async ({ page }) => {
  await visit(page, '/e2e/dialog.html');
  const dialog = page.getByRole('dialog');
  for (const title of ['單層操作', '多步驟操作']) {
    const trigger = page.getByRole('button', { name: title });
    await page.setViewportSize({ width: 390, height: 844 });
    await trigger.click();
    await expect(dialog.getByRole('heading')).toBeFocused();
    const drawer = title === '單層操作';
    await expect
      .poll(async () => Math.round((await dialog.boundingBox())?.height ?? 0))
      .toBe(drawer ? 760 : 844);
    await expect(dialog.getByRole('button', { name: '套用' })).toBeInViewport();
    await page.setViewportSize({ width: 1024, height: 844 });
    await expect(dialog).toHaveCSS('width', '510px');
    await page.mouse.click(5, 5);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(dialog).toHaveCSS('width', '390px');
    await page.evaluate(async () => {
      await Promise.all(document.getAnimations().map((a) => a.finished));
    });
    if (drawer) {
      await page.getByTestId('drawer-handle').hover();
      await page.mouse.down();
      await page.mouse.move(195, 220, { steps: 5 });
      await page.mouse.up();
    } else {
      await page.keyboard.press('Escape');
    }
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
  await checkPolicy(page);
});

test('不支援 :has() 時仍能辨認主題的焦點與選取狀態', async ({ page }) => {
  await visit(page, '/');
  await openTheme(page);
  // 模擬早期瀏覽器略過含有不支援選擇器的整條規則。
  await page.evaluate(() => {
    function dropUnsupported(parent: CSSStyleSheet | CSSGroupingRule) {
      for (let i = parent.cssRules.length - 1; i >= 0; i--) {
        const rule = parent.cssRules[i];
        if (rule instanceof CSSStyleRule && rule.selectorText.includes(':has(')) {
          parent.deleteRule(i);
        } else if (rule instanceof CSSGroupingRule) {
          dropUnsupported(rule);
        }
      }
    }
    Array.from(document.styleSheets).forEach(dropUnsupported);
  });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focused = page.locator('label:focus-within');
  await expect(focused).toHaveCSS('outline-style', 'solid');
  await expect(focused).toHaveCSS('background-color', 'rgb(72, 50, 34)');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: '星夜藍紫' })).toBeChecked();
  await expect(focused).toHaveCSS('outline-style', 'solid');
  await expect(focused).toHaveCSS('background-color', 'rgb(44, 52, 99)');
  await checkPolicy(page);
});
