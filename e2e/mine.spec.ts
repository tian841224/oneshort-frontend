import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';
import {
  apply,
  closeRoom,
  closeRooms,
  joinSecond,
  kickSecond,
  openRoom,
  review,
  update,
} from './rooms';

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);

// 建立測試會員有每分鐘的次數限制，開房的會員由同一種裝置的案例共用。
let leader: { request: APIRequestContext };
test.beforeAll(async ({ playwright }) => {
  leader = { request: await playwright.request.newContext() };
  await signIn(leader);
});
test.afterAll(() => leader.request.dispose());
test.beforeEach(({ context }) => signIn(context));
test.afterEach(closeRooms);

const main = (page: Page) => page.getByRole('main');
const tab = (page: Page, name: RegExp) =>
  page.getByRole('navigation', { name: '隊伍分頁' }).getByRole('button', { name });
const cards = (page: Page, list: string) =>
  main(page).getByRole('list', { name: list }).getByRole('listitem');

test('@party @realtime 申請取消後移除，被接受後列在我的隊伍，關閉後可以回到參與紀錄', async ({
  page,
  context,
}) => {
  const slots = [{}, { is_open: true }];
  const now = await openRoom(leader, '殘暴炎魔', {
    title: '炎魔速刷',
    requires_approval: true,
    slots,
  });
  const later = await openRoom(leader, '闇黑龍王', {
    title: '龍王首推',
    requires_approval: true,
    scheduled_at: new Date(Date.now() + 5 * 3600_000).toISOString(),
    slots,
  });
  await apply(context, now);
  await apply(context, later);

  await visit(page, '/');
  const sections = page.getByRole('navigation', { name: '主要導覽' });
  await sections.getByRole('button', { name: '隊伍', exact: true }).click();
  await expect(page).toHaveURL('/me/parties');
  await expect(main(page).getByText('你還沒有加入隊伍。')).toBeVisible();
  await verifyPage(page);

  await tab(page, /^我的申請 2$/).click();
  await expect(page).toHaveURL('/me/applications');
  await expect(cards(page, '我的申請')).toHaveCount(2);
  await expect(cards(page, '我的申請').first()).toContainText('星野凜');
  await verifyPage(page);
  await main(page).getByRole('button', { name: '取消申請龍王首推' }).click();
  const dialog = page.getByRole('dialog', { name: '取消加入申請' });
  await expect(dialog.getByText('龍王首推')).toBeVisible();
  await verifyPage(page);
  await dialog.getByRole('button', { name: '取消申請' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cards(page, '我的申請')).toHaveCount(1);
  await expect(tab(page, /^我的申請 1$/)).toBeVisible();

  await review(leader, now, 'accept');
  await expect(main(page).getByText('目前沒有等待審核的申請。')).toBeVisible({ timeout: 10_000 });
  await tab(page, /^我的隊伍$/).click();
  await expect(cards(page, '即時隊伍')).toHaveCount(1);
  await verifyPage(page);
  await cards(page, '即時隊伍').getByRole('button').click();
  await expect(page).toHaveURL('/parties/' + now);
  await expect(page.getByRole('heading', { name: '隊伍房間' })).toBeVisible();
  await page.goBack();

  await closeRoom(leader.request, now);
  await expect(cards(page, '最近關閉')).toHaveCount(1, { timeout: 10_000 });
  await verifyPage(page);
  await cards(page, '最近關閉').getByRole('button').click();
  await expect(page.getByRole('heading', { name: '隊伍已關閉' })).toBeVisible();
  await main(page).getByRole('button', { name: '回到紀錄' }).click();
  await expect(page).toHaveURL('/me/parties?view=history');
  await expect(cards(page, '今天')).toContainText('已關閉');
  await verifyPage(page);
  await checkPolicy(page);
});

test('@party @realtime 隱藏後改名仍會更新，被踢出後參與紀錄改為已離隊', async ({
  page,
  context,
}) => {
  const id = await openRoom(leader, '殘暴炎魔', {
    title: '炎魔速刷',
    slots: [{}, { is_open: true }],
  });
  await joinSecond(context.request, id);
  await visit(page, '/me/parties');
  await expect(cards(page, '即時隊伍')).toContainText('炎魔速刷');
  await update(leader, id, { hidden: true });
  await expect(cards(page, '即時隊伍')).toContainText('閒置', { timeout: 10_000 });
  await update(leader, id, { title: '炎魔改約晚上' });
  await expect(cards(page, '即時隊伍')).toContainText('炎魔改約晚上', { timeout: 10_000 });
  await tab(page, /^參與紀錄$/).click();
  await expect(cards(page, '今天')).toContainText('在隊中');
  await kickSecond(leader, id);
  await expect(cards(page, '今天')).toContainText('已離隊', { timeout: 10_000 });
  await tab(page, /^我的隊伍$/).click();
  await expect(main(page).getByText('你還沒有加入隊伍。')).toBeVisible();
  await checkPolicy(page);
});
