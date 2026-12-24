import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { components } from '../src/contract/openapi.gen';
import { localConnection } from '../scripts/local-https';
import { signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';

type CreateParty = components['schemas']['PartyCreatePartyRequest'];

const { frontend, backend } = localConnection(process.env);
const api = backend + '/api/v3';

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);

const opened: string[] = [];

/** 目前的會員開房。即時隊伍同時只能有一間，要開多間時以 scheduled_at 錯開。 */
async function openRoom({ request }: BrowserContext, target: string, room: Partial<CreateParty>) {
  const me = (await (await request.get(api + '/me')).json()) as { character: { id: string } };
  const response = await request.post(api + '/parties', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      kind: 'STANDARD',
      scope: 'PUBLIC',
      type: 'BOSS',
      leader_character_id: me.character.id,
      target_custom_name: target,
      ...room,
    } satisfies CreateParty,
  });
  expect(response.status(), await response.text()).toBe(201);
  opened.push(((await response.json()) as { id: string }).id);
}

// 建立測試會員屬於匿名寫入，以 IP 計算，每分鐘 20 次，前後案例共用。每個案例只建立一個。
test.beforeEach(({ context }) => signIn(context));
test.afterEach(async ({ context }) => {
  await Promise.all(
    opened.splice(0).map((id) =>
      context.request.delete(api + '/parties/' + id, {
        headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
      }),
    ),
  );
});

/** 每個案例用不同的目標名稱，只看得到自己建立的房間。 */
function uniqueTarget() {
  return '測試目標' + crypto.randomUUID().slice(0, 8);
}

function roomCard(page: Page, title: string) {
  return page.getByRole('main').getByRole('button', { name: title });
}

function preview(page: Page) {
  return page.getByRole('region', { name: '隊伍詳情' });
}

const bishop = { is_open: true, job_class_ids: [232], min_level: 160 };
const hero = { is_open: true, job_class_ids: [112], min_level: 130 };

test('@party @realtime 新房間會自動出現，篩選條件重新整理後保留', async ({ page, context }) => {
  const target = uniqueTarget();
  await visit(page, '/');
  await expect(page.getByRole('button', { name: '全部' })).toHaveAttribute('aria-pressed', 'true');
  const query = new URLSearchParams({ target });
  await visit(page, '/?' + query.toString());
  await expect(page.getByRole('heading', { name: '沒有符合的房間' })).toBeVisible();
  await openRoom(context, target, {
    title: '缺主教或英雄',
    channel: '16',
    slots: [{}, bishop, hero],
  });
  // 沒有重新整理，靠即時事件重讀。
  const room = roomCard(page, '缺主教或英雄');
  await expect(room).toContainText('主教 160+、英雄 130+', { timeout: 10_000 });
  await expect(room).toContainText('16 頻');
  await verifyPage(page);

  await page.getByRole('button', { name: '篩選房間' }).click();
  const dialog = page.getByRole('dialog', { name: '篩選房間' });
  await expect(dialog.getByLabel('挑戰目標')).toHaveValue(target);
  await dialog.getByLabel('職業').selectOption('主教');
  await dialog.getByLabel('等級').fill('201');
  await expect(dialog.getByRole('alert')).toHaveText('等級請輸入 1 到 200 的整數。');
  await expect(dialog.getByRole('button', { name: '套用篩選' })).toBeDisabled();
  await verifyPage(page);
  await dialog.getByLabel('等級').fill('156');
  await dialog.getByRole('button', { name: '套用篩選' }).click();
  await expect(page.getByRole('heading', { name: '沒有符合的房間' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '沒有符合的房間' })).toBeVisible();
  await expect(page.getByText(target + ' · 主教 · Lv. 156')).toBeVisible();
  await verifyPage(page);

  await page.getByRole('button', { name: '調整篩選' }).click();
  await dialog.getByLabel('等級').fill('160');
  await dialog.getByRole('button', { name: '套用篩選' }).click();
  await expect(room).toBeVisible();
  await page.getByRole('button', { name: '清除' }).click();
  await expect(page.getByRole('button', { name: '全部' })).toBeVisible();
  await expect(page).toHaveURL('/');
  await checkPolicy(page);
});

test('@party 預覽顯示缺額與成員，關閉後恢復原本的畫面', async ({ page, context, isMobile }) => {
  const target = uniqueTarget();
  // 縮短視窗，三間房就需要捲動。
  await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 500 });
  await Promise.all(
    ['第一團', '第二團', '第三團'].map((title, index) =>
      openRoom(context, target, {
        title,
        slots: [{}, bishop, hero],
        scheduled_at: new Date(Date.now() + (index + 1) * 4 * 3600_000).toISOString(),
      }),
    ),
  );
  await visit(page, '/?' + new URLSearchParams({ target }).toString());
  const rooms = page.getByRole('main').getByRole('listitem').getByRole('button');
  await expect(rooms).toHaveCount(3);
  const last = rooms.last();
  await last.scrollIntoViewIfNeeded();
  const title = /第.團/.exec((await last.textContent()) ?? '')?.[0] ?? '';
  const scrolled = () => page.getByRole('main').evaluate((element) => element.scrollTop);
  const position = await scrolled();
  expect(position).toBeGreaterThan(0);

  if (isMobile) await last.tap();
  else await last.hover();
  await expect(preview(page)).toContainText(title);
  await expect(preview(page)).toContainText('還缺 2 人');
  await expect(preview(page).getByText('星野凜')).toBeVisible();
  // 確認預覽沒有被後方的房間卡蓋住。
  await preview(page).getByRole('heading', { name: '隊伍成員' }).click({ trial: true });
  await verifyPage(page);

  if (isMobile) {
    await preview(page).getByRole('button', { name: '回到大廳' }).click();
    await expect(preview(page)).toHaveCount(0);
    await last.tap();
    await expect(preview(page)).toBeVisible();
    await page.goBack();
  } else {
    await page.mouse.move(5, 5);
    await expect(page.getByRole('heading', { name: '大廳聊天' })).toBeVisible();
    await last.focus();
    await expect(preview(page)).toBeVisible();
    await page.keyboard.press('Escape');
  }
  await expect(preview(page)).toHaveCount(0);
  expect(await scrolled()).toBe(position);
  await expect(page.getByRole('button', { name: '清除' })).toBeAttached();
  await checkPolicy(page);
});
