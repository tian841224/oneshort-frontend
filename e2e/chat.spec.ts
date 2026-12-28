import { test, expect, type Browser, type Page } from '@playwright/test';
import { currentCode, rename, signIn, switchToNew } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';
import { closeRooms, kickSecond, openRoom } from './rooms';

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);
test.afterEach(closeRooms);

/** 手機要先切到「聊天」，桌機固定顯示在右側。 */
async function showChat(page: Page) {
  // 依寬度判斷，不看按鈕是否已出現。剛載入時畫面可能還沒畫出來。
  if (isNarrow(page)) await chatTab(page).click();
}

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

/** 有未讀訊息或有人 tag 時，名稱前面會加上則數。 */
const chatTab = (page: Page) =>
  page
    .getByRole('navigation', { name: '主要導覽' })
    .getByRole('button', { name: /^(\d+ 則(未讀| tag 你的訊息))? ?聊天$/ });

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

const log = (page: Page, place = '大廳') => page.getByRole('log', { name: place + '聊天訊息' });
const input = (page: Page, place = '大廳') =>
  page.getByRole('textbox', { name: '傳訊息到' + place });
const row = (page: Page, text: string, place = '大廳') =>
  log(page, place).getByRole('listitem').filter({ hasText: text });
/** 切換聊天室的清單。 */
const rooms = (page: Page) => page.getByRole('list', { name: '聊天室' });

/** 沒有隊伍聊天。桌機固定顯示清單，手機沒有可以切換的聊天室時不顯示。 */
async function onlyLobby(page: Page, options?: { timeout: number }) {
  if (isNarrow(page)) await expect(rooms(page)).toHaveCount(0, options);
  else await expect(rooms(page).getByRole('button')).toHaveText(['大廳聊天'], options);
}

/** 聊天沒有未讀，不看通知的未讀數。 */
async function noUnread(page: Page) {
  await expect(rooms(page).getByText('則未讀')).toHaveCount(0);
  if (isNarrow(page)) await expect(chatTab(page)).toHaveAccessibleName('聊天');
}

/** 每個案例與裝置共用同一個大廳，內容不能重複。 */
function unique(text: string) {
  return text + ' ' + crypto.randomUUID().slice(0, 8);
}

async function send(page: Page, text: string, place = '大廳') {
  await input(page, place).fill(text);
  await input(page, place).press('Enter');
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

  // 後端每 5 秒接受一則，中間不做其他檢查才會被限流。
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
  await verifyPage(page);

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

test('@realtime 隊員在各自的頁面互收隊伍訊息，沒在看時顯示未讀，被踢與關房後移除', async ({
  page,
  browser,
  isMobile,
}) => {
  test.slow();
  const title = unique('炎魔兩場');
  await openChat(page);
  const other = await openOther(browser, page);
  await onlyLobby(page);
  const id = await openRoom(page, '殘暴炎魔', {
    title,
    slots: [{}, { is_open: true }, { is_open: true }],
  });
  // 房間不是在這個畫面建立的，重新整理後才會出現。
  await visit(page, '/');
  if (isMobile) await expect(rooms(page)).toHaveCount(0);
  else await expect(rooms(page).getByRole('button')).toHaveText(['大廳聊天', title]);

  // 看房時看不到隊伍聊天，入隊後自動切換。
  await visit(other, '/parties/' + id);
  const join = other.getByRole('button', { name: '加入隊伍，第 2 席' });
  await expect(join).toBeVisible();
  await onlyLobby(other);
  await join.click();
  await expect(other.getByText('已入隊')).toBeVisible();
  await showChat(other);
  await expect(input(other, '隊伍')).toBeVisible();
  await expect(other.getByRole('button', { name: '送出', exact: true })).toBeEnabled();
  const [hello, reply] = [unique('我到入口了'), unique('馬上到')];
  await send(other, hello, '隊伍');
  await expect(row(other, hello, '隊伍').getByRole('time')).toBeVisible();

  // 隊長在大廳，還沒開啟隊伍聊天。
  if (isMobile) await expect(chatTab(page)).toHaveAccessibleName(/^1 則未讀/);
  await showChat(page);
  const entry = rooms(page).getByRole('button', { name: title });
  await expect(entry).toHaveAccessibleName(/1 則未讀$/);
  await expect(row(page, hello)).toHaveCount(0);
  await verifyPage(page);
  await entry.click();
  await expect(row(page, hello, '隊伍')).toBeInViewport();
  await expect(row(page, hello, '隊伍')).not.toContainText('Lv.');
  await noUnread(page);
  await expect(page.getByRole('button', { name: '送出', exact: true })).toBeEnabled();
  await send(page, reply, '隊伍');
  await expect(row(other, reply, '隊伍')).toBeVisible();
  await verifyPage(page);
  await verifyPage(other);

  // 重新整理後從後端讀回隊伍的紀錄，不算未讀。
  await visit(page, '/parties/' + id);
  await showChat(page);
  await expect(row(page, reply, '隊伍')).toBeVisible();
  await expect(row(page, hello, '隊伍')).toHaveCount(1);
  await noUnread(page);

  // 切換聊天室與切換招募後，草稿與捲動位置都不變。
  await send(page, '長訊息'.repeat(500), '隊伍');
  await expect(row(page, '長訊息長訊息', '隊伍').getByRole('time')).toBeVisible();
  const position = () => log(page, '隊伍').evaluate((element) => element.scrollTop);
  await log(page, '隊伍').evaluate((element) => {
    element.scrollTop = 40;
  });
  await input(page, '隊伍').fill('等等集合');
  await rooms(page).getByRole('button', { name: '大廳' }).click();
  await expect(log(page, '隊伍')).toBeHidden();
  await rooms(page).getByRole('button', { name: title }).click();
  await expect(input(page, '隊伍')).toHaveValue('等等集合');
  expect(await position()).toBe(40);
  if (isMobile) await page.getByRole('button', { name: '房間', exact: true }).click();
  await page.getByRole('button', { name: /第 3 席.*按下後關閉招募/ }).click();
  await expect(page.getByRole('button', { name: /第 3 席已關閉/ })).toBeVisible();
  await showChat(page);
  await expect(input(page, '隊伍')).toHaveValue('等等集合');
  expect(await position()).toBe(40);

  await kickSecond(page, id);
  await onlyLobby(other, { timeout: 10_000 });
  await expect(log(other, '隊伍')).toHaveCount(0);
  await expect(input(other)).toBeVisible();
  await closeRooms();
  await onlyLobby(page, { timeout: 10_000 });
  await expect(input(page)).toBeVisible();
  await checkPolicy(page);
  await checkPolicy(other);
  await other.context().close();
});

test('@realtime 點訊息 tag 發言人，對方在別的聊天室時顯示則數，打開後標示那一則', async ({
  page,
  browser,
  isMobile,
}) => {
  test.slow();
  const title = unique('龍王首推');
  await openChat(page);
  const other = await openOther(browser, page);
  const hello = unique('有人要一起解天空之城嗎');
  await send(other, hello);
  await expect(row(page, hello)).toBeVisible();
  const code = await currentCode(other.request);
  await expect(row(page, hello)).toContainText('#' + code);

  // 對方改看隊伍聊天。
  await openRoom(other, '闇黑龍王', { title, slots: [{}, { is_open: true }] });
  await visit(other, '/');
  await showChat(other);
  await rooms(other).getByRole('button', { name: title }).click();
  await expect(log(other, '隊伍')).toBeVisible();
  await expect(other.getByText('則 tag 你的訊息')).toHaveCount(0);

  const reply = unique('我可以');
  await row(page, hello).getByText(hello).click();
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue('@星野凜 ');
  await verifyPage(page);
  await page.keyboard.type(reply);
  await page.keyboard.press('Enter');
  const sent = row(page, reply);
  await expect(sent.getByRole('time')).toBeVisible();
  await expect(sent.getByText('@星野凜', { exact: true })).toBeVisible();

  const lobby = rooms(other).getByRole('button', { name: /^大廳/ });
  await expect(lobby).toHaveAccessibleName(/1 則 tag 你的訊息$/);
  if (isMobile) await expect(chatTab(other)).toHaveAccessibleName(/^1 則 tag 你的訊息/);
  await verifyPage(other);
  await lobby.click();
  await expect(row(other, reply)).toHaveAttribute('data-mentioned', 'true');
  await expect(row(other, reply)).toBeInViewport();
  await expect(other.getByText('則 tag 你的訊息')).toHaveCount(0);
  await verifyPage(other);
  await checkPolicy(page);
  await checkPolicy(other);
  await closeRooms();
  await other.context().close();
});

test('@realtime 在其他裝置改名後，頂列、房間席位與說過的話自動更新', async ({ page, isMobile }) => {
  await openChat(page);
  const text = unique('有人要一起練等嗎');
  await send(page, text);
  await expect(row(page, text).getByRole('time')).toBeVisible();
  const id = await openRoom(page, '大菇菇', {
    title: unique('菇菇練等'),
    slots: [{}, { is_open: true }],
  });
  await visit(page, '/parties/' + id);
  const banner = page.getByRole('banner');
  const seat = page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem').first();
  await expect(seat).toContainText('星野凜');
  await showChat(page);
  await rooms(page).getByRole('button', { name: /^大廳/ }).click();
  await expect(row(page, text)).toContainText('星野凜');
  if (isMobile) await page.getByRole('button', { name: '房間', exact: true }).click();

  await rename(page.request, '星野澪');
  await expect(banner.getByText('星野澪')).toBeVisible();
  await expect(seat).toContainText('星野澪');
  await expect(seat).not.toContainText('星野凜');
  await verifyPage(page);
  await showChat(page);
  await expect(row(page, text)).toContainText('星野澪');
  await verifyPage(page);
  await checkPolicy(page);
});

test('@realtime 其他分頁切換過角色時不送出，文字放回輸入框，再按一次以新的角色發言', async ({
  page,
}) => {
  await openChat(page);
  await switchToNew(page.request, '蒼井');
  const text = unique('有缺主教嗎');
  await send(page, text);
  await expect(page.getByText('目前角色已變更，請確認後重新傳送。')).toBeVisible();
  await expect(input(page)).toHaveValue(text);
  await expect(row(page, text)).toHaveCount(0);
  await expect(page.getByRole('banner').getByText('蒼井')).toBeVisible();
  await verifyPage(page);
  await page.getByRole('button', { name: '送出', exact: true }).click();
  await expect(row(page, text).getByRole('time')).toBeVisible({ timeout: 10_000 });
  await expect(row(page, text)).toContainText('蒼井');
  await expect(input(page)).toHaveValue('');
});
