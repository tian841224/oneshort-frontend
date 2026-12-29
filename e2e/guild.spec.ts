import {
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test';
import { localConnection } from '../scripts/local-https';
import type { components } from '../src/contract/openapi.gen';
import { rename, signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';

test.use({ trace: 'off' });
test.beforeEach(watchPolicy);
test.beforeEach(({ page }) => signInLocally(page));

async function signInLocally(page: Page) {
  expect(frontend).toBe('https://localhost:3000');
  expect(backend).toBe('https://localhost:8080');
  await visit(page, '/e2e/session.html');
  expect(new URL(page.url()).origin).toBe(frontend);
  await signIn(page.context());
}

const { frontend, backend } = localConnection(process.env);
const guilds = backend + '/api/v3/guilds';
const headers = () => ({ origin: frontend, 'idempotency-key': crypto.randomUUID() });

async function createGuild(
  context: BrowserContext,
  data: components['schemas']['GuildCreateGuildRequest'],
) {
  const response = await context.request.post(guilds, { headers: headers(), data });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()) as components['schemas']['GuildDetailResponse'];
}

async function fromOtherDevice(browser: Browser, page: Page, act: (other: Page) => Promise<void>) {
  const other = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: page.viewportSize(),
  });
  try {
    const remote = await other.newPage();
    await watchPolicy({ page: remote });
    await visit(remote, page.url());
    await remote.getByRole('main').getByRole('button', { name: '公會設定' }).click();
    await act(remote);
    await checkPolicy(remote);
  } finally {
    await other.close();
  }
}

async function checkIcons(picker: Locator, columns: number) {
  const choices = picker.getByRole('button', { name: /^(預設盾徽|公會圖示 \d+)$/ });
  await expect(choices).toHaveCount(33);
  const sizes = await choices.evaluateAll((buttons) =>
    buttons.map((button) => {
      const { width, height, top } = button.getBoundingClientRect();
      return { width, height, top };
    }),
  );
  expect(sizes.filter(({ top }) => top === sizes[0]?.top)).toHaveLength(columns);
  expect(Math.min(...sizes.map(({ width }) => width))).toBeGreaterThanOrEqual(44);
  expect(Math.min(...sizes.map(({ height }) => height))).toBeGreaterThanOrEqual(44);
}

test('@guild @session 跨分頁登出不能插入身分確認與公會寫入之間，完成後可再按登出', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await watchPolicy({ page: other });
  await visit(other, '/');
  await other.getByRole('banner').getByText('星野凜').click();
  await visit(page, '/guilds');
  await expect(page.getByRole('heading', { name: '探索公會' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: '建立公會' }).click();
  const dialog = page.getByRole('dialog', { name: '建立公會' });
  await dialog.getByLabel('公會名稱').fill('月影' + crypto.randomUUID().slice(0, 8));
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route(
    backend + '/api/v3/me',
    async (route) => {
      const response = await route.fetch();
      waiting = true;
      await gate;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const submitted: string[] = [];
  other.on('request', (request) => {
    if (request.url() === backend + '/api/v3/auth/logout' && request.method() === 'POST')
      submitted.push('登出');
  });
  page.on('response', (response) => {
    if (response.url() === guilds && response.status() === 201) submitted.push('建立');
  });
  try {
    await dialog.getByRole('button', { name: '建立公會' }).click();
    await expect.poll(() => waiting).toBe(true);
    await other.getByRole('button', { name: '登出', exact: true }).click();
    await expect(other.getByText('登出失敗，請再試一次。')).toBeVisible();
    expect(submitted).toEqual([]);
  } finally {
    release?.();
  }
  await expect(dialog).toHaveCount(0);
  expect(submitted).toEqual(['建立']);
  await other.getByRole('button', { name: '登出', exact: true }).click();
  await expect(other.getByRole('banner').getByRole('button', { name: '登入' })).toBeVisible();
  expect(submitted).toEqual(['建立', '登出']);
  await checkPolicy(other);
  await checkPolicy(page);
});

test('@guild @realtime 會長建立與修改公會，在其他裝置改名後即時更新，再解散公會', async ({
  page,
  context,
  isMobile,
  browser,
}) => {
  test.slow();
  const name = '楓葉' + crypto.randomUUID().slice(0, 8);
  const existing = await createGuild(context, {
    name: '晨光' + crypto.randomUUID().slice(0, 8),
    join_mode: 'OPEN',
  });
  const main = page.getByRole('main');
  await visit(page, '/');
  await page
    .getByRole('navigation', { name: '主要導覽' })
    .getByRole('button', { name: '公會' })
    .click();
  await expect(page).toHaveURL('/guilds');
  await expect(main.getByRole('heading', { name: '探索公會' })).toBeVisible();
  const joined = main.getByRole('list', { name: '已加入' });
  await expect(joined.getByText(existing.name)).toBeVisible();
  const search = main.getByRole('searchbox', { name: '搜尋公會名稱' });
  const mode = main.getByRole('combobox', { name: '加入方式' });
  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin + url.pathname === guilds &&
      url.searchParams.get('q') === '龍王' &&
      url.searchParams.get('join_mode') === 'APPROVAL'
    );
  });
  await search.fill('龍王');
  await mode.selectOption({ label: '需審核' });
  expect((await filtered).ok()).toBe(true);
  await expect(main.getByText('沒有符合的公會。')).toBeVisible();
  await expect(joined.getByText(existing.name)).toBeVisible();
  await main.getByRole('button', { name: '清除條件' }).click();
  await expect(search).toHaveValue('');
  await expect(mode).toHaveValue('');
  await expect(main.getByText('沒有符合的公會。')).toHaveCount(0);
  await verifyPage(page);

  await main.getByRole('button', { name: '建立公會' }).click();
  const form = page.getByRole('dialog', { name: '建立公會' });
  await form.getByLabel('公會名稱').fill(name);
  await form.getByLabel('公會介紹').fill('週末集合\n<b>歡迎新手</b>');
  await form.getByRole('button', { name: '選擇圖示' }).click();
  const picker = page.getByRole('dialog', { name: '選擇公會圖示' });
  await expect(picker.getByRole('button', { name: /^公會圖示 / })).toHaveCount(32);
  await checkIcons(picker, isMobile ? 6 : 7);
  const viewport = page.viewportSize();
  if (isMobile && viewport) {
    await page.setViewportSize({ ...viewport, width: 320 });
    await checkIcons(picker, 6);
    await page.setViewportSize(viewport);
  }
  await verifyPage(page);
  await picker.getByRole('button', { name: '公會圖示 1', exact: true }).click();
  await form.getByRole('button', { name: '密碼', exact: true }).click();
  await form.getByLabel('公會密碼').fill('pine123');
  await verifyPage(page);
  await form.getByRole('button', { name: '建立公會' }).click();
  await expect(form).toHaveCount(0);
  await expect(page).toHaveURL('/guilds');
  await expect(main.getByText(name, { exact: true })).toHaveCount(1);
  await expect(joined.getByRole('listitem').first()).toContainText(name);
  await expect(joined.getByRole('listitem').nth(1)).toContainText(existing.name);
  await main.getByText(name, { exact: true }).click();
  await expect(page).toHaveURL(/\/guilds\/[\da-f-]+$/);
  await expect(main.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(main.getByText('週末集合 <b>歡迎新手</b>', { exact: true })).toBeVisible();
  await expect(main.getByText('星野凜', { exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: '所有公會' })).toHaveCount(0);
  await verifyPage(page);

  await page
    .getByRole('navigation', { name: '主要導覽' })
    .getByRole('button', { name: '公會' })
    .click();
  await expect(page).toHaveURL('/guilds');
  await expect(main.getByRole('heading', { name: /已加入/ })).toBeVisible();
  await expect(main.getByRole('heading', { name: '探索公會' })).toBeVisible();
  await main.getByText(name, { exact: true }).click();
  await expect(main.getByRole('heading', { name, exact: true })).toBeVisible();
  const settings = page.getByRole('dialog', { name: '公會設定' });
  await main.getByRole('button', { name: '公會設定' }).click();
  await expect(settings.getByLabel('公會密碼')).toHaveValue('');
  await settings.getByLabel('公會介紹').fill('週五晚上集合');
  const renamed = name + '夜班';
  await fromOtherDevice(browser, page, async (remote) => {
    const editor = remote.getByRole('dialog', { name: '公會設定' });
    await editor.getByLabel('公會名稱').fill(renamed);
    await editor.getByRole('button', { name: '儲存' }).click();
    await expect(remote.getByRole('heading', { name: renamed })).toBeVisible();
    await expect(page.getByRole('heading', { name: renamed, includeHidden: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(settings.getByLabel('公會介紹')).toHaveValue('週五晚上集合');
  });
  await verifyPage(page);
  await settings.getByRole('button', { name: '儲存' }).click();
  await expect(main.getByText('週五晚上集合', { exact: true })).toBeVisible();

  const url = backend + '/api/v3' + new URL(page.url()).pathname;
  const detail = (await (
    await context.request.get(url)
  ).json()) as components['schemas']['GuildDetailResponse'];
  expect(detail.icon_version).toBeTruthy();
  expect(detail.join_mode).toBe('PASSWORD');
  expect(detail.name).toBe(renamed);
  await expect(main.getByText(renamed, { exact: true })).toBeVisible({ timeout: 10_000 });

  await main.getByRole('button', { name: '公會設定' }).click();
  await settings.getByRole('button', { name: '解散公會' }).click();
  const confirm = page.getByRole('dialog', { name: '解散公會' });
  await expect(confirm.getByText(renamed, { exact: true })).toBeVisible();
  await verifyPage(page);
  await confirm.getByRole('button', { name: '解散公會' }).click();
  await expect(page).toHaveURL('/guilds');
  await expect(main.getByText(renamed, { exact: true })).toHaveCount(0);
  expect((await context.request.get(url)).status()).toBe(404);
  const removed = await context.request.delete(guilds + '/' + existing.id, { headers: headers() });
  expect(removed.status()).toBe(204);
  await checkPolicy(page);
});

test('@guild @realtime 直接進入公會首頁，其他裝置解散後回到列表並說明原因', async ({
  page,
  context,
  browser,
}) => {
  const name = '春風' + crypto.randomUUID().slice(0, 8);
  const { id } = await createGuild(context, { name, join_mode: 'OPEN' });
  await visit(page, '/guilds/' + id);
  await expect(page.getByRole('main').getByText(name, { exact: true })).toBeVisible();
  await verifyPage(page);
  await fromOtherDevice(browser, page, async (remote) => {
    const settings = remote.getByRole('dialog', { name: '公會設定' });
    await settings.getByRole('button', { name: '解散公會' }).click();
    const confirm = remote.getByRole('dialog', { name: '解散公會' });
    await confirm.getByRole('button', { name: '解散公會' }).click();
    await expect(page).toHaveURL('/guilds', { timeout: 10_000 });
    await expect(page.getByText('這個公會已解散或不存在。')).toBeVisible();
    await expect(remote).toHaveURL(frontend + '/guilds');
  });
  await checkPolicy(page);
});

const afterEvent = { timeout: 10_000 };

async function withMember(
  browser: Browser,
  leader: Page,
  name: string,
  act: (other: Page) => Promise<void>,
) {
  const context = await browser.newContext({ viewport: leader.viewportSize() });
  try {
    const other = await context.newPage();
    await watchPolicy({ page: other });
    await signInLocally(other);
    await rename(context.request, name);
    await act(other);
    await checkPolicy(other);
  } finally {
    await context.close();
  }
}

async function withApplicant(
  browser: Browser,
  leader: Page,
  data: components['schemas']['GuildCreateGuildRequest'],
  act: (applicant: Page, home: string) => Promise<void>,
) {
  await withMember(browser, leader, '雨音', async (applicant) => {
    const { id } = await createGuild(leader.context(), data);
    const home = '/guilds/' + id;
    try {
      await visit(leader, home);
      await visit(applicant, home);
      await act(applicant, home);
      await checkPolicy(leader);
    } finally {
      const url = guilds + '/' + id;
      const detail = (await (
        await leader.request.get(url)
      ).json()) as components['schemas']['GuildDetailResponse'];
      const owner = detail.my_role === 'LEADER' ? leader : applicant;
      expect((await owner.request.delete(url, { headers: headers() })).status()).toBe(204);
    }
  });
}

const member = (page: Page, name: string) =>
  page.getByRole('list', { name: '成員名單' }).getByRole('listitem').filter({ hasText: name });

async function openMembers(page: Page, home: string) {
  const link = page.getByRole('link', { name: '公會成員' });
  await expect(link).toBeVisible(afterEvent);
  await link.click();
  await expect(page).toHaveURL(home + '/members');
  await expect(member(page, '星野凜').getByText('會長', { exact: true })).toBeVisible();
}

test('@guild @guild-members @realtime 直接加入後升降幹部即時更新審核權限，轉讓後原會長能離會', async ({
  page,
  browser,
}) => {
  test.slow();
  const name = '星光' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (applicant, home) => {
    const join = applicant.getByRole('button', { name: '直接加入' });
    await expect(join).toBeVisible();
    await openMembers(page, home);
    await join.click();
    await openMembers(applicant, home);
    const other = member(page, '雨音');
    const self = member(applicant, '雨音');
    const review = applicant.getByRole('heading', { name: '入會審核' });
    await expect(self.getByText('成員', { exact: true })).toBeVisible();
    await expect(self.getByText(/^加入時間 \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)).toBeVisible();
    await expect(review).toHaveCount(0);
    await expect(other.getByText('成員', { exact: true })).toBeVisible(afterEvent);
    await verifyPage(page);
    await other.getByRole('button', { name: '升為幹部' }).click();
    await expect(self.getByText('幹部', { exact: true })).toBeVisible(afterEvent);
    await expect(review).toBeVisible();
    await other.getByRole('button', { name: '降為成員' }).click();
    await expect(self.getByText('成員', { exact: true })).toBeVisible(afterEvent);
    await expect(review).toHaveCount(0);

    await other.getByRole('button', { name: '轉讓會長' }).click();
    const transfer = page.getByRole('dialog', { name: '轉讓會長' });
    await expect(transfer).toContainText('雨音');
    await verifyPage(page);
    await transfer.getByRole('button', { name: '確認轉讓' }).click();
    await expect(self.getByText('會長', { exact: true })).toBeVisible(afterEvent);
    await expect(review).toBeVisible();
    await expect(member(page, '星野凜').getByText('成員', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '入會審核' })).toHaveCount(0);
    await page.getByRole('button', { name: '離開公會' }).click();
    await page
      .getByRole('dialog', { name: '離開公會' })
      .getByRole('button', { name: '確認離開' })
      .click();
    await expect(page).toHaveURL('/guilds');
    await expect(
      applicant.getByRole('list', { name: '成員名單' }).getByRole('listitem'),
    ).toHaveCount(1, afterEvent);
    await expect(self.getByText('會長', { exact: true })).toBeVisible();
  });
});

test('@guild @guild-members @realtime 輸入錯誤密碼後可更正加入，被移除後退出名單並回到公會首頁', async ({
  page,
  browser,
}) => {
  test.slow();
  const name = '朝露' + crypto.randomUUID().slice(0, 8);
  const password = 'maple123';
  await withApplicant(
    browser,
    page,
    { name, join_mode: 'PASSWORD', password },
    async (applicant, home) => {
      const join = applicant.getByRole('button', { name: '輸入密碼' });
      await expect(join).toBeVisible();
      await openMembers(page, home);
      await join.click();
      const form = applicant.getByRole('dialog');
      await form.getByLabel('公會密碼').fill('wrong');
      await form.getByRole('button', { name: '加入公會' }).click();
      await expect(form.getByText('公會密碼錯誤，請重新輸入。')).toBeVisible();
      await expect(member(page, '雨音')).toHaveCount(0);
      await verifyPage(applicant);
      await form.getByLabel('公會密碼').fill(password);
      await form.getByRole('button', { name: '加入公會' }).click();
      await expect(form).toHaveCount(0);
      await openMembers(applicant, home);
      await expect(member(applicant, '雨音')).toBeVisible();
      await member(page, '雨音').getByRole('button', { name: '移除' }).click();
      const remove = page.getByRole('dialog', { name: '移除成員' });
      await expect(remove).toContainText('雨音');
      await remove.getByRole('button', { name: '確認移除' }).click();
      await expect(applicant).toHaveURL(home, afterEvent);
      await expect(join).toBeVisible();
      await expect(applicant.getByRole('link', { name: '公會成員' })).toHaveCount(0);
      await expect(member(page, '雨音')).toHaveCount(0);
      await verifyPage(applicant);
    },
  );
});

async function pendingRequestIds(leader: Page, url: string) {
  const response = await leader.request.get(url);
  expect(response.status()).toBe(200);
  const queue = (await response.json()) as components['schemas']['PageGuildPendingRequestItem'];
  expect(queue.next_cursor).toBeNull();
  return queue.items.map(({ id }) => id);
}

for (const mode of ['OPEN', 'PASSWORD'] as const) {
  const action = mode === 'OPEN' ? '直接加入' : '輸入密碼';
  test(`@guild @guild-members @realtime 待審時改為「${action}」，恢復連線後可在原頁加入並撤銷原申請`, async ({
    page,
    browser,
  }) => {
    const name = '霜月' + crypto.randomUUID().slice(0, 8);
    await withApplicant(browser, page, { name, join_mode: 'APPROVAL' }, async (applicant, home) => {
      const detail = backend + '/api/v3' + home;
      const requests = detail + '/join-requests';
      const pending = applicant.getByRole('main').getByText('待審核', { exact: true });
      const members = applicant.getByRole('link', { name: '公會成員' });
      await applicant.getByRole('button', { name: '申請加入' }).click();
      await expect(pending).toBeVisible();
      await expect(members).toHaveCount(0);
      const original = await pendingRequestIds(page, requests);
      expect(original).toHaveLength(1);
      expect(original[0]).toBeTruthy();
      await verifyPage(applicant);

      const password = 'maple123';
      const offline = applicant.getByRole('status').filter({ hasText: '目前離線' });
      await applicant.context().setOffline(true);
      await expect(offline).toBeVisible();
      const changed = await page.request.patch(detail, {
        headers: headers(),
        data: {
          join_mode: mode,
          ...(mode === 'PASSWORD' && { password }),
        } satisfies components['schemas']['GuildUpdateGuildRequest'],
      });
      expect(changed.status()).toBe(200);
      expect(await pendingRequestIds(page, requests)).toEqual(original);

      const [refreshed] = await Promise.all([
        applicant.waitForResponse(
          (response) => response.url() === detail && response.request().method() === 'GET',
          afterEvent,
        ),
        applicant.context().setOffline(false),
      ]);
      expect(refreshed.status()).toBe(200);
      await expect(offline).toHaveCount(0);
      await expect(applicant).toHaveURL(home);
      const join = applicant.getByRole('button', { name: action });
      await expect(join).toBeEnabled(afterEvent);
      await expect(pending).toHaveCount(0);
      await expect(members).toHaveCount(0);
      await join.click();
      if (mode === 'PASSWORD') {
        const form = applicant.getByRole('dialog');
        await form.getByLabel('公會密碼').fill(password);
        await form.getByRole('button', { name: '加入公會' }).click();
        await expect(form).toHaveCount(0);
      }
      await expect(members).toBeVisible(afterEvent);
      await expect(applicant).toHaveURL(home);
      expect(await pendingRequestIds(page, requests)).toEqual([]);
      const guild = (await (
        await applicant.request.get(detail)
      ).json()) as components['schemas']['GuildDetailResponse'];
      expect(guild.my_role).toBe('MEMBER');
    });
  });
}

test('@guild @guild-members @realtime 離頁重送沿用待審申請，婉拒後再申請由幹部接受，會長與新成員即時更新名單', async ({
  page,
  browser,
}) => {
  test.slow();
  const name = '雪原' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'APPROVAL' }, async (applicant, home) => {
    const apply = applicant.getByRole('button', { name: '申請加入' });
    const pending = applicant.getByRole('main').getByText('待審核', { exact: true });
    const requests = page.getByRole('list', { name: '入會審核' }).getByRole('listitem');
    const request = requests.filter({ hasText: '雨音' });
    const url = backend + '/api/v3' + home + '/join-requests';
    await expect(apply).toBeVisible();
    await openMembers(page, home);
    await expect(page.getByText('目前沒有待審的入會申請。')).toBeVisible();
    await apply.click();
    await expect(pending).toBeVisible();
    await expect(request).toBeVisible(afterEvent);
    const original = await pendingRequestIds(page, url);
    expect(original).toHaveLength(1);
    expect(original[0]).toBeTruthy();
    await applicant
      .getByRole('navigation', { name: '主要導覽' })
      .getByRole('button', { name: '公會', exact: true })
      .click();
    await expect(applicant).toHaveURL('/guilds');
    await expect(applicant.getByRole('heading', { name: '探索公會' })).toBeVisible();
    await applicant.goBack();
    await expect(applicant).toHaveURL(home);
    await expect(apply).toBeVisible();
    await expect(pending).toHaveCount(0);
    const resubmitted = applicant.waitForResponse(
      (response) => response.url() === url && response.request().method() === 'POST',
    );
    await apply.click();
    expect((await resubmitted).status()).toBe(201);
    await expect(pending).toBeVisible();
    expect(await pendingRequestIds(page, url)).toEqual(original);
    await expect(requests).toHaveCount(1);
    await expect(request).toBeVisible();
    await expect(member(page, '雨音')).toHaveCount(0);
    await verifyPage(page);
    await request.getByRole('button', { name: '婉拒' }).click();
    const reject = page.getByRole('dialog', { name: '婉拒入會申請' });
    await reject.getByLabel('婉拒原因（選填）').fill('本週暫停收人');
    await verifyPage(page);
    await reject.getByRole('button', { name: '確認婉拒' }).click();
    await expect(request).toHaveCount(0);
    await expect(apply).toBeVisible(afterEvent);
    await expect(pending).toHaveCount(0);

    await withMember(browser, page, '青檸', async (officer) => {
      const join = await officer.request.post(url, { headers: headers(), data: {} });
      expect(join.status()).toBe(201);
      const candidate = requests.filter({ hasText: '青檸' });
      await expect(candidate).toBeVisible(afterEvent);
      await candidate.getByRole('button', { name: '接受' }).click();
      const promoted = member(page, '青檸');
      await promoted.getByRole('button', { name: '升為幹部' }).click();
      await expect(promoted.getByText('幹部', { exact: true })).toBeVisible();
      await visit(officer, home);
      await openMembers(officer, home);
      await expect(officer.getByText('目前沒有待審的入會申請。')).toBeVisible();

      await apply.click();
      await expect(pending).toBeVisible();
      await expect(request).toBeVisible(afterEvent);
      await request.getByRole('button', { name: '婉拒' }).click();
      await expect(reject).toBeVisible();
      const review = officer.getByRole('list', { name: '入會審核' }).getByRole('listitem');
      await expect(review).toHaveCount(1, afterEvent);
      await expect(review).toContainText('雨音');
      await review.getByRole('button', { name: '接受' }).click();
      await expect(reject).toHaveCount(0, afterEvent);
      await expect(page.getByText('目前沒有待審的入會申請。')).toBeVisible();
      await expect(request).toHaveCount(0);
      await expect(member(page, '雨音')).toBeVisible();
      await expect(officer.getByText('目前沒有待審的入會申請。')).toBeVisible();
      await openMembers(applicant, home);
      const rows = applicant.getByRole('list', { name: '成員名單' }).getByRole('listitem');
      await expect(rows).toHaveCount(3);
      await expect(rows).toContainText(['星野凜', '青檸', '雨音']);
      await expect(member(applicant, '青檸').getByText('幹部', { exact: true })).toBeVisible();
      await expect(member(applicant, '雨音').getByText('成員', { exact: true })).toBeVisible();
      await verifyPage(applicant);
    });
  });
});
