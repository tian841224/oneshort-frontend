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
import { signIn } from './member';
import { checkPolicy, verifyPage, visit, watchPolicy } from './page-checks';

test.use({ trace: 'off' });
test.beforeEach(watchPolicy);
test.beforeEach(async ({ page, context }) => {
  expect(frontend).toBe('https://localhost:3000');
  expect(backend).toBe('https://localhost:8080');
  await visit(page, '/e2e/session.html');
  expect(new URL(page.url()).origin).toBe(frontend);
  await signIn(context);
});

const { frontend, backend } = localConnection(process.env);
const guilds = backend + '/api/v3/guilds';
const headers = () => ({ origin: frontend, 'idempotency-key': crypto.randomUUID() });

async function createGuild(context: BrowserContext, name: string) {
  const response = await context.request.post(guilds, {
    headers: headers(),
    data: { name, join_mode: 'OPEN' } satisfies components['schemas']['GuildCreateGuildRequest'],
  });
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
  const existing = await createGuild(context, '晨光' + crypto.randomUUID().slice(0, 8));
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
  const { id } = await createGuild(context, name);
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
