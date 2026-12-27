import { test, expect, type Browser, type Page } from '@playwright/test';
import { signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';
import { closeRooms, openRoom } from './rooms';

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);
test.afterEach(closeRooms);

/** 手機要先切到「聊天」，桌機固定顯示在右側。 */
async function showChat(page: Page) {
  const entry = page.getByRole('button', { name: '聊天', exact: true });
  if (await entry.isVisible()) await entry.click();
}

async function openChat(page: Page) {
  await signIn(page.context());
  await visit(page, '/');
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  await showChat(page);
  await expect(input(page)).toBeVisible();
  await expect(page.getByRole('button', { name: '送出', exact: true })).toBeEnabled();
}

/** 以另一個帳號開啟大廳聊天。版面與目前的裝置相同。 */
async function openOther(browser: Browser, page: Page) {
  const other = await browser.newContext({ viewport: page.viewportSize() });
  const otherPage = await other.newPage();
  await openChat(otherPage);
  return otherPage;
}

const log = (page: Page) => page.getByRole('log', { name: '大廳聊天訊息' });
const input = (page: Page) => page.getByRole('textbox', { name: '傳訊息到大廳' });
const row = (page: Page, text: string) => log(page).getByRole('listitem').filter({ hasText: text });

/** 每個案例與裝置共用同一個大廳，內容不能重複。 */
function unique(text: string) {
  return text + ' ' + crypto.randomUUID().slice(0, 8);
}

async function send(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press('Enter');
}

test('@realtime 兩個瀏覽器互收大廳訊息，太頻繁時鎖定並自動重送', async ({ page, browser }) => {
  test.slow();
  await openChat(page);
  const other = await openOther(browser, page);
  const [hello, reply, next] = [unique('有人要打炎魔嗎'), unique('我可以'), unique('在入口集合')];

  await send(page, hello);
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue('');
  await expect(row(page, hello).getByRole('time')).toBeVisible();
  await expect(row(other, hello)).toBeVisible();
  await send(other, reply);
  await expect(row(page, reply)).toBeVisible();
  await verifyPage(page);

  await send(page, next);
  await expect(row(page, next)).toContainText('未送出');
  await expect(input(page)).toHaveValue(/^傳送太頻繁，\d 秒後可再傳送$/);
  await expect(input(page)).not.toBeEditable();
  await verifyPage(page);
  await expect(row(page, next).getByRole('time')).toBeVisible({ timeout: 10_000 });
  await expect(input(page)).toBeEditable();
  await expect(input(page)).toHaveValue('');
  await expect(row(page, next)).toHaveCount(1);
  await expect(row(other, next)).toHaveCount(1);

  // 重新整理後從後端讀回同一份紀錄。
  await visit(page, '/');
  await showChat(page);
  await expect(row(page, next)).toBeInViewport();
  await expect(row(page, hello)).toHaveCount(1);
  await checkPolicy(page);
  await other.context().close();
});

test('@realtime 看舊訊息時不跳動，按「新訊息」回到最下方', async ({ page, browser, isMobile }) => {
  test.slow();
  await openChat(page);
  const other = await openOther(browser, page);
  const [long, next] = [unique('長訊息'.repeat(500)), unique('新的一則')];
  const position = () => log(page).evaluate((element) => element.scrollTop);
  const fromBottom = () =>
    log(page).evaluate(
      ({ scrollHeight, scrollTop, clientHeight }) => scrollHeight - scrollTop - clientHeight,
    );
  const newer = page.getByRole('button', { name: '新訊息', exact: true });

  await send(page, long);
  await expect(row(page, long).getByRole('time')).toBeVisible();
  expect(await fromBottom()).toBeLessThan(2);
  await log(page).evaluate((element) => {
    element.scrollTop = 40;
  });
  await send(other, next);
  await expect(newer).toBeVisible();
  expect(await position()).toBe(40);
  await expect(row(page, next)).not.toBeInViewport();
  await verifyPage(page);
  // 手機切換分頁時，聊天會隱藏再顯示。
  await page.getByRole('button', { name: '房間', exact: true }).click();
  await showChat(page);
  await expect(newer).toBeVisible();
  expect(await position()).toBe(40);
  // 旋轉螢幕時會在手機與桌機版面之間切換。
  const size = page.viewportSize() ?? { width: 0, height: 0 };
  await page.setViewportSize({ ...size, width: isMobile ? 1440 : 390 });
  await expect(page.getByRole('button', { name: '聊天', exact: true })).toBeVisible({
    visible: !isMobile,
  });
  await page.setViewportSize(size);
  await expect(newer).toBeVisible();
  expect(await position()).toBe(40);
  if (!isMobile) {
    // 桌機預覽房間卡時，右欄改為顯示房間。
    const title = unique('預覽');
    await openRoom(other, '殘暴炎魔', { title, slots: [{}, { is_open: true }] });
    await page.getByRole('main').getByRole('button', { name: title }).hover();
    await expect(page.getByRole('region', { name: '隊伍詳情' })).toBeVisible();
    await expect(log(page)).toBeHidden();
    await page.getByRole('banner').hover();
    await expect(newer).toBeVisible();
    expect(await position()).toBe(40);
  }
  await newer.click();
  await expect(row(page, next)).toBeInViewport();
  await expect(newer).toHaveCount(0);
  expect(await fromBottom()).toBeLessThan(2);
  // 開房的帳號關閉瀏覽器後就不能再關房。
  await closeRooms();
  await other.context().close();
});

test('@realtime 沒有登入時看得到大廳訊息，送出時要先登入，文字保留', async ({ page }) => {
  await visit(page, '/');
  await showChat(page);
  await expect(log(page)).toBeVisible();
  await expect(page.getByRole('button', { name: '送出', exact: true })).toBeEnabled();
  await send(page, '晚點見');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(input(page)).toHaveValue('晚點見');
  await verifyPage(page);
  await checkPolicy(page);
});
