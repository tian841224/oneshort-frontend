import { expect, type Page, test } from '@playwright/test';
import { localConnection } from '../scripts/local-https';
import type { components } from '../src/contract/openapi.gen';
import { signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';
import { closeRoom, closeRooms, joinSecond, openRoom } from './rooms';

type Schemas = components['schemas'];

const { frontend, backend } = localConnection(process.env);
const api = backend + '/api/v3';

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);
test.beforeEach(({ context }) => signIn(context));
test.afterEach(closeRooms);

/** 桌機為頂列的鈴鐺，手機為「通知」分頁。 */
const entry = (page: Page, isMobile: boolean) =>
  isMobile
    ? page.getByRole('navigation', { name: '主要導覽' }).getByRole('button', { name: /通知$/ })
    : page.getByRole('banner').getByRole('button', { name: /^通知/ });
const notifications = (page: Page) => page.getByRole('region', { name: '通知', exact: true });
const rows = (page: Page) => notifications(page).getByRole('listitem');

test('@notification @realtime 收到通知時更新未讀數，可以前往房間，全部已讀與清除', async ({
  page,
  context,
  playwright,
  isMobile,
}) => {
  const member = await playwright.request.newContext();
  await signIn({ request: member });
  await visit(page, '/');
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  const open = entry(page, isMobile);
  await open.click();
  await expect(notifications(page).getByText('目前沒有通知')).toBeVisible();
  await verifyPage(page);
  if (isMobile) await page.getByRole('button', { name: '房間', exact: true }).click();
  else await page.keyboard.press('Escape');
  await expect(notifications(page)).toHaveCount(0);

  // 頁面開著時，其他會員加入隊伍。
  const id = await openRoom(context, '殘暴炎魔', {
    title: '一起打王',
    slots: [{}, { is_open: true }],
  });
  await joinSecond(member, id);
  await expect(open).toHaveAccessibleName(/1 則未讀/);
  await verifyPage(page);
  await open.click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('星野凜已加入隊伍');
  await verifyPage(page);
  await rows(page).getByRole('button').click();
  await expect(page).toHaveURL('/parties/' + id);
  await expect(page.getByRole('heading', { name: '隊伍房間' })).toBeVisible();
  await expect(notifications(page)).toHaveCount(0);
  await expect(page.getByText('則未讀')).toHaveCount(0);

  // 展開時收到的通知直接出現在清單。
  await open.click();
  await expect(rows(page)).toHaveCount(1);
  const left = await member.delete(`${api}/parties/${id}/members/me?all=true`, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
  });
  expect(left.ok(), await left.text()).toBe(true);
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('星野凜已離開隊伍');
  await expect(open).toHaveAccessibleName(/1 則未讀/);
  const readAll = notifications(page).getByRole('button', { name: '全部已讀' });
  await readAll.click();
  await expect(page.getByText('則未讀')).toHaveCount(0);
  await expect(readAll).toBeDisabled();
  await verifyPage(page);
  await notifications(page).getByRole('button', { name: '全部清除' }).click();
  await expect(notifications(page).getByText('目前沒有通知')).toBeVisible();

  // 重新整理後從後端讀回，已經清除。
  await page.reload();
  await expect(page.getByRole('heading', { name: '隊伍房間' })).toBeVisible();
  await open.click();
  await expect(notifications(page).getByText('目前沒有通知')).toBeVisible();
  await checkPolicy(page);
  await closeRooms();
  await member.dispose();
});

test('@notification @realtime 房間關閉後點選通知留在原畫面說明', async ({
  page,
  context,
  playwright,
  isMobile,
}) => {
  const leader = await playwright.request.newContext();
  await signIn({ request: leader });
  const id = await openRoom({ request: leader }, '闇黑龍王', {
    title: '龍王首推',
    slots: [{}, { is_open: true }],
  });
  await joinSecond(context.request, id);
  // 只補上很長的隊伍名稱，其他內容來自後端。
  await page.route(api + '/me/notifications', async (route) => {
    const response = await route.fetch();
    const list = (await response.json()) as Schemas['PageMessagingNotificationItem'];
    const items = list.items.map((item) => ({
      ...item,
      data: { ...(item.data as object), party_title: '龍王首推，'.repeat(12) },
    }));
    await route.fulfill({ response, json: { ...list, items } });
  });
  await visit(page, '/');
  await expect(page.getByRole('banner').getByText('星野凜')).toBeVisible();
  await closeRoom(leader, id);
  const open = entry(page, isMobile);
  await expect(open).toHaveAccessibleName(/1 則未讀/);
  await open.click();
  // 名稱截斷，時間仍完整顯示。
  await expect(rows(page).getByRole('time')).toBeInViewport({ ratio: 1 });
  await rows(page)
    .getByRole('button', { name: /房主已關閉房間/ })
    .click();
  await expect(notifications(page).getByText('這間房已關閉。')).toBeVisible();
  await verifyPage(page);
  await expect(page).toHaveURL('/');
  await expect(page.getByText('則未讀')).toHaveCount(0);
  await expect(notifications(page).getByText('這間房已關閉。')).toHaveCount(0, { timeout: 7000 });
  await checkPolicy(page);
  await closeRooms();
  await leader.dispose();
});
