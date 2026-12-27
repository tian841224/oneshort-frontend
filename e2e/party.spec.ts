import {
  type APIRequestContext,
  type APIResponse,
  expect,
  type Page,
  test,
} from '@playwright/test';
import type { components } from '../src/contract/openapi.gen';
import { localConnection } from '../scripts/local-https';
import { signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';

type Schemas = components['schemas'];
type CreateParty = Schemas['PartyCreatePartyRequest'];

const { frontend, backend } = localConnection(process.env);
const api = backend + '/api/v3';

// trace 會記錄 Cookie 與 Set-Cookie。
test.use({ trace: 'off' });
test.beforeEach(watchPolicy);

const opened: [APIRequestContext, string][] = [];

async function currentCharacter(request: APIRequestContext) {
  const me = (await (await request.get(api + '/me')).json()) as { character: { id: string } };
  return me.character.id;
}

/** 目前的會員開房。即時隊伍同時只能有一間，要開多間時以 scheduled_at 錯開。 */
async function openRoom(
  { request }: { request: APIRequestContext },
  target: string,
  room: Partial<CreateParty>,
) {
  const response = await request.post(api + '/parties', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      kind: 'STANDARD',
      scope: 'PUBLIC',
      type: 'BOSS',
      leader_character_id: await currentCharacter(request),
      target_custom_name: target,
      ...room,
    } satisfies CreateParty,
  });
  expect(response.status(), await response.text()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  opened.push([request, id]);
  return id;
}

async function closeRoom(request: APIRequestContext, id: string) {
  await request.delete(api + '/parties/' + id, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
  });
}

// 建立測試會員屬於匿名寫入，以 IP 計算，每分鐘 20 次，前後案例共用。
// 每個案例只建立一個，開房的另一位會員由同一種裝置的案例共用。
let leader: { request: APIRequestContext };
test.beforeAll(async ({ playwright }) => {
  leader = { request: await playwright.request.newContext() };
  await signIn(leader);
});
test.afterAll(() => leader.request.dispose());
test.beforeEach(({ context }) => signIn(context));
test.afterEach(() => Promise.all(opened.splice(0).map((room) => closeRoom(...room))));

/** 隊長審核唯一一筆待審申請。 */
async function review(id: string, action: Schemas['PartyReviewAction']) {
  const applications = api + '/parties/' + id + '/applications';
  const { items } = (await (
    await leader.request.get(applications)
  ).json()) as Schemas['PagePartyPendingApplicationResponse'];
  expect(items).toHaveLength(1);
  const reviewed = await leader.request.patch(`${applications}/${items[0]?.id ?? ''}`, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { action } satisfies Schemas['PartyReviewRequest'],
  });
  expect(reviewed.ok(), await reviewed.text()).toBe(true);
}

/** 隊長踢出第 2 席的隊員。 */
async function kickSecond(id: string) {
  const { slots } = (await (
    await leader.request.get(api + '/parties/' + id)
  ).json()) as Schemas['PartyDetailResponse'];
  const kicked = await leader.request.delete(
    `${api}/parties/${id}/members/${slots[1]?.member?.member_id ?? ''}`,
    { headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() } },
  );
  expect(kicked.ok(), await kicked.text()).toBe(true);
}

/** 讓目前的會員直接加入第 2 席。 */
async function joinSecond(request: APIRequestContext, id: string) {
  const { slots } = (await (
    await leader.request.get(api + '/parties/' + id)
  ).json()) as Schemas['PartyDetailResponse'];
  const joined = await request.post(api + '/parties/' + id + '/members', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { character_id: await currentCharacter(request), slot_id: slots[1]?.id ?? '' },
  });
  expect(joined.ok(), await joined.text()).toBe(true);
}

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

/** 從大廳的預覽進入房間。 */
async function enterFromPreview(page: Page, title: string, isMobile: boolean) {
  if (isMobile) await roomCard(page, title).tap();
  else await roomCard(page, title).hover();
  await preview(page).getByRole('button', { name: '進入房間' }).click();
}

function inRoom(page: Page) {
  return page.getByRole('heading', { name: '隊伍房間' });
}

const open = { is_open: true };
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
  await expect(room).toContainText('1 / 3', { timeout: 10_000 });
  await expect(room).toContainText('16 頻');
  await verifyPage(page);

  await page.getByRole('button', { name: '篩選' }).click();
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

test('@party 預覽顯示空位條件與成員，關閉或進房後返回都恢復原本的畫面', async ({
  page,
  context,
  isMobile,
}) => {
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
  await expect(preview(page)).toContainText('主教 Lv.160+');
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

  const lobby = page.url();
  for (const back of [
    () => page.getByRole('main').getByRole('button', { name: '回到大廳' }).click(),
    () => page.goBack(),
  ]) {
    await enterFromPreview(page, title, isMobile);
    await expect(inRoom(page)).toBeVisible();
    expect(await scrolled()).toBe(0);
    await back();
    await expect(page).toHaveURL(lobby);
    await expect.poll(scrolled).toBe(position);
  }
  await expect(page.getByRole('button', { name: '清除' })).toBeAttached();
  await checkPolicy(page);
});

test('@party @realtime 看房、入席與離隊，隊長關閉房間後回到大廳', async ({ page, isMobile }) => {
  const target = uniqueTarget();
  const id = await openRoom(leader, target, {
    title: '一起打王',
    note: '新手也可以來。',
    slots: [{}, open, { ...hero, min_level: 200 }],
  });
  const filters = '/?' + new URLSearchParams({ target }).toString();
  await visit(page, filters);
  await enterFromPreview(page, '一起打王', isMobile);
  await expect(inRoom(page)).toBeVisible();
  await expect(page).toHaveURL('/parties/' + id);
  await expect(page.getByText('看房中')).toBeVisible();
  await expect(page.getByText('新手也可以來。')).toBeVisible();
  const seats = page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem');
  await expect(seats.nth(2)).toContainText('沒有符合此條件的角色');
  await verifyPage(page);

  await page.getByRole('button', { name: '加入隊伍，第 2 席' }).click();
  await expect(page.getByText('已入隊')).toBeVisible();
  await expect(seats.nth(1)).toContainText('（你的角色）');
  await expect(inRoom(page)).toBeFocused();
  await verifyPage(page);

  await page.getByRole('button', { name: '離開隊伍' }).click();
  const dialog = page.getByRole('dialog', { name: '離開隊伍' });
  await expect(dialog.getByText('確定要讓這個角色離開隊伍嗎？')).toBeVisible();
  await verifyPage(page);
  await dialog.getByRole('button', { name: '離開隊伍' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('看房中')).toBeVisible();

  await page.getByRole('button', { name: '離開房間' }).click();
  await expect(page).toHaveURL(filters);
  await enterFromPreview(page, '一起打王', isMobile);
  await expect(inRoom(page)).toBeVisible();
  // 沒有重新整理，靠即時事件得知房間關閉。
  await closeRoom(leader.request, id);
  await expect(page.getByText('這間房已關閉或不再公開。')).toBeVisible({ timeout: 10_000 });
  await expect(page).toHaveURL(filters);
  await checkPolicy(page);
});

test('@party @realtime 密碼房輸入正確的密碼後才能進入，被踢出後回到大廳', async ({
  page,
  isMobile,
}) => {
  const target = uniqueTarget();
  const id = await openRoom(leader, target, {
    title: '朋友優先',
    requires_password: true,
    password: 'maple',
    slots: [{}, open],
  });
  // 還沒驗證時，直接開啟網址會回到大廳輸入密碼。
  const dialog = page.getByRole('dialog', { name: '請輸入房間密碼' });
  await visit(page, '/parties/' + id);
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL('/');
  await verifyPage(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
  await expect(dialog).toHaveCount(0);

  const filters = '/?' + new URLSearchParams({ target }).toString();
  await visit(page, filters);
  await enterFromPreview(page, '朋友優先', isMobile);
  const password = dialog.getByLabel('房間密碼');
  await password.fill('wrong');
  await dialog.getByRole('button', { name: '確認' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('密碼錯誤，請再試一次。');
  await expect(dialog.getByRole('button', { name: '確認' })).toBeDisabled();
  await verifyPage(page);
  await password.fill('maple');
  await password.press('Enter');
  await expect(inRoom(page)).toBeVisible();
  await page.reload();
  await expect(page.getByText('看房中')).toBeVisible();

  // 沒有重新整理，靠即時事件得知密碼改變。
  const changed = await leader.request.patch(api + '/parties/' + id, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { password: 'orange' } satisfies Schemas['PartyUpdatePartyRequest'],
  });
  expect(changed.ok(), await changed.text()).toBe(true);
  await expect(dialog.getByRole('alert')).toHaveText('驗證已失效，請重新輸入密碼。', {
    timeout: 10_000,
  });
  await expect(page).toHaveURL(filters);
  await verifyPage(page);
  await password.fill('orange');
  await password.press('Enter');
  await expect(inRoom(page)).toBeVisible();
  await expect(page).toHaveURL('/parties/' + id);

  await page.getByRole('button', { name: '加入隊伍，第 2 席' }).click();
  await expect(page.getByText('已入隊')).toBeVisible();
  await kickSecond(id);
  await expect(page.getByText('你已被移出這支隊伍。')).toBeVisible({ timeout: 10_000 });
  await expect(page).toHaveURL(filters);
  await expect(dialog).toHaveCount(0);
  await checkPolicy(page);
});

/** 開啟建房視窗。 */
async function startRoom(page: Page) {
  await visit(page, '/');
  await page.getByRole('button', { name: '建立房間' }).click();
  return page.getByRole('dialog', { name: '建立房間' });
}

test('@party 設定空位與分身後建立房間，關閉後回到大廳', async ({ page, context }) => {
  const alt = await context.request.post(api + '/me/characters', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      name: '雨音',
      player_code: crypto.randomUUID().slice(0, 8),
      job_class_id: 312,
      level: 128,
    } satisfies Schemas['IdentityCreateCharacterRequest'],
  });
  expect(alt.status(), await alt.text()).toBe(201);
  const title = '炎魔兩場' + crypto.randomUUID().slice(0, 8);
  const basics = await startRoom(page);
  await basics.getByRole('button', { name: '下一步' }).click();
  await expect(basics.getByRole('alert')).toHaveText(['請輸入房間名稱。', '請選擇挑戰目標。']);
  await expect(basics.getByLabel('房間名稱')).toBeFocused();
  await verifyPage(page);
  await basics.getByLabel('房間名稱').fill(title);
  await basics.getByLabel('挑戰目標').selectOption('殘暴炎魔');
  await basics.getByLabel('遊戲頻道').fill('12');
  await basics.getByRole('button', { name: '密碼' }).click();
  await basics.getByLabel('房間密碼').fill('maple');
  await basics.getByRole('button', { name: '下一步' }).click();

  const seats = page.getByRole('dialog', { name: '設定空位' });
  await expect(seats.getByRole('listitem')).toHaveCount(6);
  await seats.getByRole('button', { name: '加入我的角色，第 2 席' }).click();
  await expect(seats.getByRole('listitem').nth(1)).toContainText('雨音');
  await verifyPage(page);
  await seats.getByRole('button', { name: '批次設定' }).click();
  const batch = page.getByRole('dialog', { name: '批次設定條件' });
  await batch.getByRole('button', { name: '06' }).click();
  await batch.getByLabel('職業').selectOption('主教');
  await batch.getByLabel('最低等級').fill('160');
  await batch.getByLabel('最高等級').fill('140');
  await expect(batch.getByRole('alert')).toHaveText('等級下限不可大於上限。');
  await expect(batch.getByRole('button', { name: '套用' })).toBeDisabled();
  await verifyPage(page);
  await batch.getByLabel('最高等級').fill('');
  await batch.getByLabel('空位備註').fill('需要祈禱技能');
  await batch.getByRole('button', { name: '套用' }).click();
  for (let count = 0; count < 2; count += 1) {
    await seats.getByRole('button', { name: '減少一席' }).click();
  }
  await expect(seats.getByRole('listitem')).toHaveCount(4);
  await seats.getByRole('button', { name: '建立房間' }).click();

  await expect(inRoom(page)).toBeVisible();
  opened.push([context.request, new URL(page.url()).pathname.split('/').at(-1) ?? '']);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('12 頻')).toBeVisible();
  await expect(page.getByText('需密碼')).toBeVisible();
  const members = page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem');
  await expect(members).toHaveCount(4);
  await expect(members.nth(1)).toContainText('雨音');
  await expect(members.nth(2)).toContainText('主教 Lv.160+需要祈禱技能');
  await verifyPage(page);

  await page.getByRole('button', { name: '移除雨音' }).click();
  const remove = page.getByRole('dialog', { name: '移除分身' });
  await expect(remove.getByText('第 2 席 · Lv. 128 箭神')).toBeVisible();
  await verifyPage(page);
  await remove.getByRole('button', { name: '移除' }).click();
  await expect(remove).toHaveCount(0);
  await expect(members.nth(1)).toContainText('開放');

  const close = page.getByRole('dialog', { name: '關閉房間' });
  await page.getByRole('button', { name: '關閉房間' }).click();
  await verifyPage(page);
  await close.getByRole('button', { name: '關閉房間' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
  await expect(roomCard(page, title)).toHaveCount(0);
  await expect(page.getByText('這間房已關閉或不再公開。')).toHaveCount(0);
  await checkPolicy(page);
});

test('@party 用鍵盤搜尋地圖，建立快速隊伍', async ({ page, context }) => {
  const basics = await startRoom(page);
  await basics.getByRole('button', { name: '快速隊伍' }).click();
  await basics.getByLabel('房間名稱').fill('菇菇練等');
  await basics.getByLabel('房間類型').selectOption('練功');
  const map = basics.getByRole('button', { name: /^挑戰目標/ });
  await map.click();
  const search = basics.getByRole('combobox', { name: '搜尋地圖' });
  await expect(search).toBeFocused();
  await verifyPage(page);
  // 收起清單時視窗仍開著，焦點回到欄位。
  await search.press('Escape');
  await expect(search).toHaveCount(0);
  await expect(map).toBeFocused();
  await map.press('Enter');
  await search.fill('大菇菇');
  // 清單會蓋住下方的欄位，捲動後最後一項仍點得到。
  await basics.getByRole('option').filter({ hasText: '大菇菇' }).last().click({ trial: true });
  await search.press('Enter');
  await expect(basics.getByRole('button', { name: '挑戰目標：大菇菇' })).toBeFocused();
  await basics.getByLabel('席位數').selectOption('3 人');
  await verifyPage(page);
  await basics.getByRole('button', { name: '建立房間' }).click();

  await expect(inRoom(page)).toBeVisible();
  opened.push([context.request, new URL(page.url()).pathname.split('/').at(-1) ?? '']);
  await expect(page.getByText('大菇菇 · 即時')).toBeVisible();
  const members = page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem');
  await expect(members).toHaveCount(3);
  await checkPolicy(page);
});

test('@party 開啟不存在的房間時回到大廳，以通知說明', async ({ page }) => {
  await visit(page, '/parties/' + crypto.randomUUID());
  await expect(page.getByText('這間房已關閉或不再公開。')).toBeVisible();
  await expect(page).toHaveURL('/');
  await verifyPage(page);
  await expect(page.getByText('這間房已關閉或不再公開。')).toHaveCount(0, { timeout: 10_000 });
  await checkPolicy(page);
});

test('@party @realtime 申請後可以取消，被婉拒、接受與踢出時都會更新並說明', async ({ page }) => {
  const id = await openRoom(leader, uniqueTarget(), {
    title: '需要審核',
    requires_approval: true,
    slots: [{}, open],
  });
  await visit(page, '/parties/' + id);
  const apply = page.getByRole('button', { name: '加入申請，第 2 席' });
  const withdraw = page.getByRole('button', { name: '取消申請，第 2 席' });
  await apply.click();
  await expect(page.getByText('申請已送出')).toBeVisible();
  await verifyPage(page);

  await withdraw.click();
  const dialog = page.getByRole('dialog', { name: '取消加入申請' });
  await verifyPage(page);
  await dialog.getByRole('button', { name: '取消申請' }).click();
  await expect(page.getByText('看房中')).toBeVisible();

  await apply.click();
  await expect(withdraw).toBeVisible();
  await review(id, 'reject');
  await expect(page.getByRole('alert')).toHaveText('你的申請未通過。', { timeout: 10_000 });
  await expect(apply).toBeVisible();
  await verifyPage(page);

  await apply.click();
  await expect(withdraw).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await review(id, 'accept');
  await expect(page.getByText('已入隊')).toBeVisible({ timeout: 10_000 });
  await kickSecond(id);
  await expect(page.getByRole('alert')).toHaveText('星野凜已被踢出這支隊伍。', { timeout: 10_000 });
  await expect(page.getByRole('heading', { name: '隊伍詳情' })).toBeVisible();
  await checkPolicy(page);
});

test('@party @realtime 房主在房間審核申請，之後踢出隊員', async ({ page, context }) => {
  const id = await openRoom(context, uniqueTarget(), {
    title: '缺一主教',
    requires_approval: true,
    slots: [{}, open],
  });
  await visit(page, '/parties/' + id);
  await expect(inRoom(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /待審申請/ })).toHaveCount(0);
  const applied = await leader.request.post(api + '/parties/' + id + '/applications', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      character_id: await currentCharacter(leader.request),
    } satisfies Schemas['PartyApplyRequest'],
  });
  expect(applied.status(), await applied.text()).toBe(201);

  // 沒有重新整理，靠即時事件得知有人申請。
  await page.getByRole('button', { name: '待審申請 1' }).click({ timeout: 10_000 });
  const dialog = page.getByRole('dialog', { name: '審核申請' });
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await verifyPage(page);
  await dialog.getByRole('button', { name: '接受星野凜' }).click();
  await expect(dialog.getByRole('status')).toHaveText('星野凜已加入第 2 席。');
  await expect(dialog.getByText('目前沒有待審申請。')).toBeVisible();
  await verifyPage(page);
  await dialog.getByRole('button', { name: '關閉' }).click();
  await expect(inRoom(page)).toBeFocused();

  const seat = page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem').nth(1);
  await expect(seat).toContainText('星野凜');
  await verifyPage(page);
  await seat.getByRole('button', { name: '踢出星野凜' }).click();
  const kick = page.getByRole('dialog', { name: '踢出隊員' });
  await verifyPage(page);
  await kick.getByRole('button', { name: '踢出' }).click();
  await expect(kick).toHaveCount(0);
  await expect(seat).toContainText('開放');
  await checkPolicy(page);
});

test('@party @realtime 房主切換招募並調整空位，剛有人加入時保留成員與修改', async ({
  page,
  context,
}) => {
  const id = await openRoom(context, uniqueTarget(), {
    title: '邊打邊補人',
    slots: [{}, { job_class_ids: [232], min_level: 120, note: '需要祈禱' }, open, open],
  });
  await visit(page, '/parties/' + id);
  const seat = page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem');
  const dialog = page.getByRole('dialog');
  const alert = dialog.getByRole('alert');
  await expect(seat.nth(1)).toContainText('主教 Lv.120+');

  // 第一次開啟時才下載編輯視窗，關閉後焦點仍要回到按鈕。
  const settings = page.getByRole('button', { name: '編輯房間' });
  await settings.focus();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(settings).toBeFocused();

  // 鍵盤操作整列，切換後焦點留在同一列。
  await seat
    .nth(1)
    .getByRole('button', { name: /按下後關閉招募/ })
    .focus();
  await page.keyboard.press('Enter');
  const shut = seat.nth(1).getByRole('button', { name: '第 2 席已關閉，按下後開放招募' });
  await expect(shut).toBeFocused();
  await expect(seat.nth(1)).toHaveText('關閉調整條件');
  await verifyPage(page);

  // 關閉中仍能修改條件，重新開放才顯示。
  await page.getByRole('button', { name: '調整條件，第 2 席' }).click();
  await dialog.getByLabel('最低等級').fill('180');
  await dialog.getByLabel('最高等級').fill('140');
  await expect(dialog.getByText('等級下限不可大於上限。')).toBeVisible();
  await verifyPage(page);
  await dialog.getByLabel('最低等級').fill('140');
  await dialog.getByLabel('最高等級').fill('180');
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(seat.nth(1)).toHaveText('關閉調整條件');
  // 點列中沒有按鈕的位置也能切換。
  await seat.nth(1).getByText('關閉', { exact: true }).click({ force: true });
  await expect(seat.nth(1)).toContainText('主教 Lv.140–180需要祈禱');

  // 刪除第 3 席並修改第 4 席，送出途中有人加入第 3 席。
  const { slots } = (await (
    await leader.request.get(api + '/parties/' + id)
  ).json()) as Schemas['PartyDetailResponse'];
  let joined: APIResponse | undefined;
  await page.route(api + '/parties/' + id, async (route) => {
    if (route.request().method() === 'PUT' && !joined) {
      joined = await leader.request.post(api + '/parties/' + id + '/members', {
        headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
        data: {
          character_id: await currentCharacter(leader.request),
          slot_id: slots[2]?.id ?? '',
        } satisfies Schemas['PartyJoinRequest'],
      });
    }
    await route.continue();
  });
  await page.getByRole('button', { name: '調整空位' }).click();
  await dialog.getByRole('button', { name: '刪除，第 3 席' }).click();
  await dialog.getByRole('button', { name: '設條件，第 3 席' }).click();
  await dialog.getByLabel('最低等級').fill('100');
  await dialog.getByRole('button', { name: '儲存' }).click();
  await verifyPage(page);
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(alert).toHaveText('第 3 席剛有人加入，請確認後再儲存。', { timeout: 10_000 });
  expect(joined?.ok()).toBe(true);
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await verifyPage(page);
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(seat).toHaveCount(4);
  await expect(seat.nth(2)).toContainText('踢出');
  await expect(seat.nth(3)).toContainText('Lv.100+');

  // 後端已存好新增的空位但回應遺失，重送後只多一席。
  let lost = false;
  await page.route(api + '/parties/' + id, async (route) => {
    if (route.request().method() !== 'PUT' || lost) return route.fallback();
    lost = true;
    expect((await route.fetch()).ok()).toBe(true);
    return route.abort();
  });
  await page.getByRole('button', { name: '調整空位' }).click();
  await dialog.getByRole('button', { name: '新增空位' }).click();
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(alert).toHaveText('沒有收到儲存結果，再按一次「儲存」才能修改。');
  await expect(dialog.getByRole('button', { name: '新增空位' })).toBeDisabled();
  await verifyPage(page);
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(seat).toHaveCount(5);
  await checkPolicy(page);
});

test('@party @realtime 房主把審核改成密碼，待審申請隨之取消', async ({ page, context }) => {
  const id = await openRoom(context, uniqueTarget(), {
    title: '缺一主教',
    requires_approval: true,
    slots: [{}, open],
  });
  const applied = await leader.request.post(api + '/parties/' + id + '/applications', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      character_id: await currentCharacter(leader.request),
    } satisfies Schemas['PartyApplyRequest'],
  });
  expect(applied.status(), await applied.text()).toBe(201);
  await visit(page, '/parties/' + id);
  await expect(page.getByRole('button', { name: '待審申請 1' })).toBeVisible();

  // 自訂的挑戰目標不在選單的主檔中，仍要能沿用。
  const dialog = page.getByRole('dialog', { name: '編輯房間' });
  await page.getByRole('button', { name: '編輯房間' }).click();
  await expect(dialog.getByLabel('出發時間')).toHaveCount(0);
  await dialog.getByLabel('房間名稱').fill('缺一主教，要密碼');
  await dialog.getByRole('button', { name: '密碼' }).click();
  await expect(dialog.getByRole('status')).toHaveText('儲存後，1 筆待審申請會取消。');
  await dialog.getByLabel('房間密碼').fill('mushroom');
  await verifyPage(page);
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '缺一主教，要密碼' })).toBeVisible();
  await expect(page.getByText('需密碼')).toBeVisible();
  await expect(page.getByRole('button', { name: /待審申請/ })).toHaveCount(0);

  // 密碼留空時沿用原本的密碼，知道密碼的人仍能加入。
  await page.getByRole('button', { name: '編輯房間' }).click();
  await expect(dialog.getByLabel('房間密碼')).toHaveValue('');
  await dialog.getByLabel('遊戲頻道').fill('12');
  await dialog.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('12 頻')).toBeVisible();
  const entered = await leader.request.post(api + '/parties/' + id + '/members', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      character_id: await currentCharacter(leader.request),
      password: 'mushroom',
    } satisfies Schemas['PartyJoinRequest'],
  });
  expect(entered.ok(), await entered.text()).toBe(true);
  await checkPolicy(page);
});

test('@party 房主隱藏房間後其他人看不到，重新公開後恢復', async ({ page, context }) => {
  const id = await openRoom(context, uniqueTarget(), { title: '一起打王', slots: [{}, open] });
  const readByOther = async () => (await leader.request.get(api + '/parties/' + id)).status();
  await visit(page, '/parties/' + id);
  await expect(inRoom(page)).toBeVisible();
  await page.getByRole('button', { name: '隱藏房間' }).click();
  await expect(page.getByText('閒置')).toBeVisible();
  expect(await readByOther()).toBe(404);
  await verifyPage(page);
  await page.getByRole('button', { name: '重新公開' }).click();
  await expect(page.getByText('已入隊')).toBeVisible();
  expect(await readByOther()).toBe(200);
  await checkPolicy(page);
});

test('@party @realtime 離開隱藏的房間時直接回到大廳', async ({ page, context }) => {
  const id = await openRoom(leader, uniqueTarget(), { title: '一起打王', slots: [{}, open] });
  await joinSecond(context.request, id);
  await visit(page, '/parties/' + id);
  await expect(page.getByText('已入隊')).toBeVisible();
  const hidden = await leader.request.patch(api + '/parties/' + id, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { hidden: true } satisfies Schemas['PartyUpdatePartyRequest'],
  });
  expect(hidden.ok(), await hidden.text()).toBe(true);
  await expect(page.getByText('閒置')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: '離開隊伍' }).click();
  await page
    .getByRole('dialog', { name: '離開隊伍' })
    .getByRole('button', { name: '離開隊伍' })
    .click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: '所有房間' })).toBeVisible();
  await expect(page.getByText('這間房已關閉或不再公開。')).toHaveCount(0);
});

test('@party @realtime 房主關閉房間後，隊員仍能查看原因與成員', async ({ page, context }) => {
  const id = await openRoom(leader, uniqueTarget(), {
    title: '一起打王',
    slots: [{}, open, open],
  });
  await joinSecond(context.request, id);
  await visit(page, '/parties/' + id);
  await expect(page.getByText('已入隊')).toBeVisible();
  await closeRoom(leader.request, id);
  const ended = page.getByRole('heading', { name: '隊伍已關閉' });
  await expect(ended).toBeVisible({ timeout: 10_000 });
  await expect(ended).toBeFocused();
  await expect(page.getByText('房主已關閉房間。')).toBeVisible();
  await expect(page.getByRole('list', { name: '隊伍成員' }).getByRole('listitem')).toHaveCount(2);
  await verifyPage(page);
  await page.reload();
  await expect(ended).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: '回到大廳' }).click();
  await expect(page).toHaveURL('/');
  await checkPolicy(page);
});

test('@party 房間因閒置而隱藏時，在大廳詢問是否還在', async ({ page, context }) => {
  const id = await openRoom(context, uniqueTarget(), { title: '一起打王', slots: [{}, open] });
  // 後端要閒置一小時才會提醒，只替換讀到的提醒與房間狀態，確認仍送到後端。
  let idle = true;
  await page.route(api + '/me/notifications*', async (route) => {
    const response = await route.fetch();
    const item = {
      id: crypto.randomUUID(),
      type: 'party.idle_warning',
      actor: null,
      created_at: new Date().toISOString(),
      read_at: null,
      data: { party_id: id, stage: 'FINAL_WARNED' },
    } satisfies Schemas['MessagingNotificationItem'];
    await route.fulfill({ response, json: { items: [item], next_cursor: null } });
  });
  await page.route(api + '/parties/' + id, async (route) => {
    const response = await route.fetch();
    const party = (await response.json()) as Schemas['PartyDetailResponse'];
    await route.fulfill({
      response,
      json: idle ? { ...party, status: 'HIDDEN', hidden_reason: 'IDLE' } : party,
    });
  });
  await visit(page, '/');
  const prompt = page.getByRole('dialog', { name: '你還在隊伍裡嗎？' });
  await expect(prompt.getByText('一起打王')).toBeVisible();
  await expect(prompt.getByRole('timer')).toHaveText(/^房間將在 0[45]:\d\d 後關閉。$/);
  await verifyPage(page);
  const confirmed = page.waitForResponse(`${api}/parties/${id}/liveness`);
  idle = false;
  await prompt.getByRole('button', { name: '我還在' }).click();
  expect((await confirmed).status()).toBe(204);
  await expect(prompt).toHaveCount(0);
  await checkPolicy(page);
});

test('@party 快速加入依篩選條件入席，沒有符合的房間時留在大廳', async ({ page }) => {
  const target = uniqueTarget();
  const filters = '/?' + new URLSearchParams({ target }).toString();
  // 需審核的房間會出現在列表，但不能快速加入。
  await openRoom(leader, target, {
    title: '需要審核',
    requires_approval: true,
    slots: [{}, open],
    scheduled_at: new Date(Date.now() + 4 * 3600_000).toISOString(),
  });
  await visit(page, filters);
  await page.getByRole('button', { name: '快速加入' }).click();
  await expect(page.getByText('目前沒有符合條件的開放房')).toBeVisible();
  await verifyPage(page);

  const id = await openRoom(leader, target, { title: '缺一就開', slots: [{}, open] });
  await page.getByRole('button', { name: '快速加入' }).click();
  await expect(page).toHaveURL('/parties/' + id);
  await expect(page.getByText('已入隊')).toBeVisible();
  await page.getByRole('button', { name: '回到大廳' }).click();
  await expect(page).toHaveURL(filters);
  await checkPolicy(page);
});
