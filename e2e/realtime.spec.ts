import { test, expect, type Page, type WebSocket as PageSocket } from '@playwright/test';
import { localConnection } from '../scripts/local-https';
import { currentCode, signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';

const { frontend, backend, websocket } = localConnection(process.env);

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);

function watchSockets(page: Page) {
  const sockets: PageSocket[] = [];
  page.on('websocket', (socket) => {
    expect(socket.url()).toBe(websocket + '/ws');
    sockets.push(socket);
  });
  return sockets;
}

test('@realtime 其他瀏覽器連線後，大廳的在線人數依後端推送更新', async ({
  page,
  browser,
  isMobile,
}) => {
  test.slow();
  const pushes: number[] = [];
  page.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      const frame = JSON.parse(String(payload)) as {
        type?: string;
        data: { online_count: number };
      };
      if (frame.type === 'system.online_count') pushes.push(frame.data.online_count);
    });
  });
  await Promise.all([page.waitForResponse(backend + '/api/v3/stats/online'), visit(page, '/')]);
  const start = pushes.length;
  const other = await browser.newContext();
  // 後端每 10 秒比對一次人數，有變動才推送。前一個案例的連線這時才離線，可能剛好抵銷人數，沒收到就再加一條連線。
  await expect(async () => {
    await visit(await other.newPage(), '/');
    await expect
      .poll(() => pushes.slice(start).some((count) => count >= 2), { timeout: 12_000 })
      .toBe(true);
  }).toPass({ timeout: 50_000 });
  const shown = isMobile
    ? page.getByRole('banner')
    : page.getByRole('heading', { name: /^線上成員/ });
  await expect
    .poll(async () => {
      const count = (pushes.at(-1) ?? 0).toLocaleString('zh-TW');
      // 人數與單位在手機上是兩個 flex 項目，innerText 會以換行分開。
      const text = (await shown.innerText()).replace(/\s+/g, ' ');
      return text.includes(count + (isMobile ? ' 在線連線' : ' 位'));
    })
    .toBe(true);
  await verifyPage(page);
  await checkPolicy(page);
  await other.close();
});

test('@realtime 桌機左側列出線上成員，可以用角色代碼搜尋', async ({ page, context, isMobile }) => {
  test.slow();
  await signIn(context);
  const code = await currentCode(context.request);
  await visit(page, '/');
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  const members = page
    .getByRole('navigation', { name: '主要導覽' })
    .getByRole('region', { name: /^線上成員/ });
  if (isMobile) {
    await expect(members).toHaveCount(0);
    return;
  }
  // 後端每 10 秒更新名單，有變動才通知，前端最多每 30 秒重讀一次。
  await expect(members.getByRole('listitem').first()).toBeVisible({ timeout: 50_000 });
  await members.getByLabel('搜尋名稱或代碼').fill('#' + code.toLowerCase());
  const found = members.getByRole('listitem');
  await expect(found).toHaveCount(1, { timeout: 50_000 });
  await expect(found).toContainText('星野凜');
  await expect(found).toContainText('#' + code);
  await verifyPage(page);
  await members.getByLabel('搜尋名稱或代碼').fill('#' + code + 'ZZ');
  await expect(members.getByText('沒有符合的成員')).toBeVisible();
  await verifyPage(page);
  // 視窗較矮時，選單整個捲動，仍看得到名單。
  await page.setViewportSize({ width: 1024, height: 600 });
  await members.getByText('沒有符合的成員').scrollIntoViewIfNeeded();
  await expect(members.getByText('沒有符合的成員')).toBeInViewport();
  await verifyPage(page);
  await checkPolicy(page);
});

test('@realtime 登出後改用新身分連線，離線恢復後重新連線', async ({ page, context }) => {
  await signIn(context);
  const sockets = watchSockets(page);
  await visit(page, '/');
  const banner = page.getByRole('banner');
  await banner.getByText('星野凜').click();
  await expect.poll(() => sockets.length).toBe(1);
  await page.getByRole('button', { name: '登出', exact: true }).click();
  await expect(banner.getByRole('button', { name: '登入' })).toBeVisible();
  await expect.poll(() => sockets.length).toBe(2);
  expect(sockets[0]?.isClosed()).toBe(true);
  expect(sockets[1]?.isClosed()).toBe(false);
  await context.setOffline(true);
  await expect(page.getByRole('status')).toContainText('目前離線');
  await context.setOffline(false);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect.poll(() => sockets.length).toBeGreaterThanOrEqual(3);
  await expect.poll(() => sockets.at(-1)?.isClosed()).toBe(false);
});

test('@realtime 同帳號連線超過上限時提示已暫停，釋出名額後恢復', async ({ page, context }) => {
  test.slow();
  await signIn(context);
  const sockets = watchSockets(page);
  await visit(page, '/');
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  await expect.poll(() => sockets.length).toBe(1);
  // 以同一個 cookie 逐條補滿名額，直到後端拒絕為止。
  const filled = await page.evaluate(async (url) => {
    const opened: WebSocket[] = [];
    for (;;) {
      const socket = new WebSocket(url);
      const accepted = await new Promise<boolean>((resolve) => {
        socket.onopen = () => {
          resolve(true);
        };
        socket.onclose = () => {
          resolve(false);
        };
      });
      if (!accepted || opened.length >= 20) break;
      opened.push(socket);
    }
    window.addEventListener('release', () => {
      for (const socket of opened) socket.close();
    });
    return opened.length;
  }, websocket + '/ws');
  expect(filled).toBe(9);
  const extra = await context.newPage();
  await visit(extra, '/');
  const notice = extra.getByRole('status');
  await expect(notice).toHaveText('開啟的分頁過多，即時更新已暫停', { timeout: 30_000 });
  await verifyPage(extra);
  await expect(page.getByRole('status')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('release')));
  await expect(notice).toHaveCount(0, { timeout: 40_000 });
});

test('@realtime 頂列的標誌、在線人數與角色選單在各種寬度都不重疊，桌機不顯示人數', async ({
  page,
  context,
}) => {
  await signIn(context);
  // 真實的推送會蓋掉固定的人數，因此連線也由測試接手，不送任何事件。
  await page.routeWebSocket(websocket + '/ws', () => undefined);
  await page.route(backend + '/api/v3/stats/online', (route) =>
    route.fulfill({
      json: { online_count: 12_840 },
      headers: {
        'access-control-allow-origin': frontend,
        'access-control-allow-credentials': 'true',
      },
    }),
  );
  await visit(page, '/');
  const banner = page.getByRole('banner');
  await expect(banner.getByText('星野凜')).toBeVisible();
  const count = banner.getByText('在線連線').locator('..');
  await expect(count).toContainText('12,840');
  for (const width of [360, 375, 390, 480, 1024, 1440, 320]) {
    await page.setViewportSize({ width, height: 844 });
    if (width < 360 || width >= 1024) await expect(count).toBeHidden();
    else await expect(count).toBeVisible();
    const overlaps = await banner.evaluate((header) => {
      const parts = Array.from(header.children).filter(
        (part) => part.getBoundingClientRect().width > 0,
      );
      // 內容溢出自己的區塊，或區塊碰到下一個區塊，都算重疊。
      return parts.filter((part, index) => {
        const next = parts[index + 1]?.getBoundingClientRect().left ?? Infinity;
        return part.scrollWidth > part.clientWidth + 1 || part.getBoundingClientRect().right > next;
      }).length;
    });
    expect(overlaps, `寬度 ${String(width)}`).toBe(0);
    if (width >= 360) {
      const account = banner.getByRole('button', { name: /星野凜/ });
      expect((await account.boundingBox())?.width, `寬度 ${String(width)}`).toBe(170);
    }
  }
});
