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
import { closeRoom, closeRooms, joinSecond, opened, openRoom } from './rooms';

test.use({ trace: 'off' });
test.beforeEach(watchPolicy);
test.beforeEach(({ page }) => signInLocally(page));
test.afterEach(closeRooms);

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
    await remote.getByRole('main').getByRole('link', { name: '公會設定' }).click();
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
  const nav = main.getByRole('navigation', { name: '公會功能' });
  await expect(nav.getByRole('link')).toHaveText([
    '介紹',
    '公告',
    '隊伍',
    '行事曆',
    '成員',
    '設定',
  ]);
  await expect(nav.getByRole('link', { name: '公會公告' })).toHaveAttribute('aria-current', 'page');
  await expect(main.getByRole('heading', { name: '公會介紹' })).toHaveCount(0);
  await nav.getByRole('link', { name: '公會介紹' }).click();
  await expect(main.getByRole('heading', { name: '公會公告' })).toHaveCount(0);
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
  const settings = page.getByRole('form', { name: '公會設定' });
  await main.getByRole('link', { name: '公會設定' }).click();
  await expect(settings.getByLabel('公會密碼')).toHaveValue('');
  await settings.getByLabel('公會介紹').fill('週五晚上集合');
  const renamed = name + '夜班';
  await fromOtherDevice(browser, page, async (remote) => {
    const editor = remote.getByRole('form', { name: '公會設定' });
    await editor.getByLabel('公會名稱').fill(renamed);
    await editor.getByRole('button', { name: '儲存' }).click();
    await expect(
      remote.getByRole('main').getByRole('heading', { name: renamed, exact: true }),
    ).toBeVisible();
    await expect(main.getByRole('heading', { name: renamed, exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(settings.getByLabel('公會介紹')).toHaveValue('週五晚上集合');
  });
  await verifyPage(page);
  await settings.getByRole('button', { name: '儲存' }).click();
  await expect(settings).toHaveCount(0);
  await nav.getByRole('link', { name: '公會介紹' }).click();
  await expect(main.getByText('週五晚上集合', { exact: true })).toBeVisible();

  const url = backend + '/api/v3' + new URL(page.url()).pathname;
  const detail = (await (
    await context.request.get(url)
  ).json()) as components['schemas']['GuildDetailResponse'];
  expect(detail.icon_version).toBeTruthy();
  expect(detail.join_mode).toBe('PASSWORD');
  expect(detail.name).toBe(renamed);
  await expect(main.getByText(renamed, { exact: true })).toBeVisible({ timeout: 10_000 });

  await main.getByRole('link', { name: '公會設定' }).click();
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
    const settings = remote.getByRole('form', { name: '公會設定' });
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

test('@guild @guild-party @realtime 成員建立公會隊伍，只有本會看得到並能從清單入隊', async ({
  browser,
  page,
}) => {
  test.slow();
  const name = '暮星' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (viewer, home) => {
    const title = '炎魔' + crypto.randomUUID().slice(0, 8);
    const parties = backend + '/api/v3/parties';
    const teams = (current: Page) => current.getByRole('link', { name: '公會隊伍' });
    await expect(teams(viewer)).toHaveCount(0);
    await viewer.getByRole('button', { name: '直接加入' }).click();
    await teams(viewer).click();
    await teams(page).click();
    await expect(page.getByText('目前沒有公會隊伍。')).toBeVisible();
    await viewer.getByRole('button', { name: '建立隊伍' }).click();
    const form = viewer.getByRole('dialog', { name: '建立公會隊伍' });
    await expect(form).toContainText(`只有「${name}」的成員看得到這支隊伍。`);
    await expect(form.getByText('快速隊伍')).toHaveCount(0);
    await form.getByLabel('房間名稱').fill(title);
    await form.getByLabel('挑戰目標').selectOption('殘暴炎魔');
    await verifyPage(viewer);
    await form.getByRole('button', { name: '下一步' }).click();
    const seats = viewer.getByRole('dialog', { name: '設定空位' });
    await seats.getByRole('button', { name: '建立房間' }).click();
    await expect(viewer.getByRole('main').getByRole('heading', { name: title })).toBeVisible();
    const path = new URL(viewer.url()).pathname;
    const id = path.slice('/parties/'.length);
    opened.push([viewer.request, id]);
    try {
      const data = await viewer.request.get(parties + '/' + id);
      expect(await data.json()).toMatchObject({
        scope: 'GUILD',
        guild_id: home.slice('/guilds/'.length),
        kind: 'STANDARD',
      });
      const card = page.getByRole('main').getByRole('button', { name: new RegExp(title) });
      await expect(card).toBeVisible(afterEvent);
      await verifyPage(page);
      const anonymous = await browser.newContext();
      try {
        const rejected = await anonymous.request.get(parties + '/' + id);
        expect(rejected.status()).toBe(404);
        expect(await rejected.text()).not.toContain(title);
        const lobby = await anonymous.request.get(parties);
        expect(lobby.status()).toBe(200);
        expect(await lobby.text()).not.toContain(title);
      } finally {
        await anonymous.close();
      }
      await card.click();
      await expect(page).toHaveURL(path);
      await expect(page.getByRole('button', { name: '進入房間' })).toHaveCount(0);
      await page.getByRole('button', { name: '加入隊伍，第 2 席' }).click();
      await expect(page.getByText('已入隊', { exact: true })).toBeVisible();
      await verifyPage(page);
    } finally {
      await closeRooms();
    }
  });
});

test('@guild @guild-party 公會的密碼房只向現任成員要求密碼，通過後不用再輸入就能入隊', async ({
  browser,
  page,
}) => {
  test.slow();
  const name = '曉霧' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (viewer, home) => {
    const title = '公會炎魔' + crypto.randomUUID().slice(0, 6);
    const id = await openRoom(page, title, {
      title,
      scope: 'GUILD',
      guild_id: home.slice('/guilds/'.length),
      requires_password: true,
      password: 'maple',
      slots: [{}, { is_open: true }],
    });
    const path = '/parties/' + id;
    const prompt = viewer.getByRole('dialog', { name: '請輸入房間密碼' });
    try {
      // 實際重新載入文件，才能在 WebKit 核對回應的 CSP 標頭。
      await viewer.route(frontend + path, (route) => route.continue());
      await visit(viewer, path);
      await expect(viewer).toHaveURL('/');
      await expect(viewer.getByText('這間房已關閉或不再公開。')).toBeVisible();
      await expect(prompt).toHaveCount(0);
      await expect(viewer.getByText(title)).toHaveCount(0);

      await visit(viewer, home);
      await viewer.getByRole('button', { name: '直接加入' }).click();
      await viewer.getByRole('link', { name: '公會隊伍' }).click();
      await viewer
        .getByRole('main')
        .getByRole('button', { name: new RegExp(title) })
        .click();
      const confirm = prompt.getByRole('button', { name: '確認' });
      await prompt.getByLabel('房間密碼').fill('wrong');
      await confirm.click();
      await expect(prompt.getByText('密碼錯誤，請再試一次。')).toBeVisible();
      await verifyPage(viewer);
      await prompt.getByLabel('房間密碼').fill('maple');
      await confirm.click();
      await expect(viewer).toHaveURL(path);
      await viewer.getByRole('button', { name: '加入隊伍，第 2 席' }).click();
      await expect(viewer.getByText('已入隊', { exact: true })).toBeVisible();
      await expect(prompt).toHaveCount(0);
    } finally {
      await closeRooms();
    }
  });
});

test('@guild @guild-party @realtime 幹部不是隊長時，加入審核房仍要申請', async ({
  browser,
  page,
}) => {
  const name = '霧月' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (viewer, home) => {
    await openMembers(page, home);
    await viewer.getByRole('button', { name: '直接加入' }).click();
    // 等入會完成再換頁，否則瀏覽器會中斷還沒送達的申請。
    await expect(viewer.getByRole('link', { name: '公會隊伍' })).toBeVisible();
    const id = await openRoom(page, '炎魔審核團', {
      title: '本會幹部申請',
      scope: 'GUILD',
      guild_id: home.slice('/guilds/'.length),
      requires_approval: true,
      slots: [{}, { is_open: true }],
    });
    try {
      await visit(viewer, '/parties/' + id);
      const apply = viewer.getByRole('button', { name: '加入申請，第 2 席' });
      const close = viewer.getByRole('button', { name: '關閉房間' });
      await expect(apply).toBeVisible();
      await expect(close).toHaveCount(0);
      // 升為幹部後不必重新整理就能管理。
      await member(page, '雨音').getByRole('button', { name: '升為幹部' }).click();
      await expect(close).toBeVisible(afterEvent);
      await apply.click();
      await expect(viewer.getByText('申請已送出')).toBeVisible();
      await expect(viewer.getByRole('button', { name: '取消申請，第 2 席' })).toBeVisible();
      await verifyPage(viewer);
    } finally {
      await closeRooms();
    }
  });
});

test('@guild @guild-party @realtime 離開公會後立即收起公會隊伍，重新開啟網址也看不到', async ({
  browser,
  page,
}) => {
  test.slow();
  const name = '寒星' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (viewer, home) => {
    const title = '公會限定' + crypto.randomUUID().slice(0, 8);
    const guildId = home.slice('/guilds/'.length);
    const id = await openRoom(page, title, {
      title,
      scope: 'GUILD',
      guild_id: guildId,
      slots: [{}, { is_open: true }],
    });
    const parties = backend + '/api/v3/parties';
    const path = '/parties/' + id;
    await viewer.route(frontend + path, (route) => route.continue());
    try {
      await viewer.getByRole('button', { name: '直接加入' }).click();
      await viewer.getByRole('link', { name: '公會隊伍' }).click();
      await viewer
        .getByRole('main')
        .getByRole('button', { name: new RegExp(title) })
        .click();
      const room = viewer.getByRole('main').getByRole('heading', { name: title });
      await expect(room).toBeVisible();
      const left = await viewer.request.delete(backend + '/api/v3' + home + '/members/me', {
        headers: headers(),
      });
      expect(left.status()).toBe(204);
      await expect(room).toHaveCount(0, afterEvent);
      await expect(viewer).toHaveURL('/');
      for (const resource of [parties + '/' + id, parties + '?guild_id=' + guildId]) {
        const response = await viewer.request.get(resource);
        expect(response.status()).toBe(404);
        expect(await response.text()).not.toContain(title);
      }
      await visit(viewer, path);
      await expect(viewer).toHaveURL('/');
      await expect(viewer.getByText(title)).toHaveCount(0);
      await visit(viewer, home + '?view=parties');
      await expect(viewer.getByRole('button', { name: '直接加入' })).toBeVisible();
      await expect(viewer.getByText(title)).toHaveCount(0);
    } finally {
      await closeRooms();
    }
  });
});

test('@guild @guild-calendar @realtime 公會行事曆只列本人在本會的預約，按場次進入房間，離會後看不到', async ({
  browser,
  page,
  isMobile,
}) => {
  test.slow();
  const name = '夜曲' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (viewer, home) => {
    const target = '殘暴炎魔' + crypto.randomUUID().slice(0, 6);
    const other = '公開場次' + crypto.randomUUID().slice(0, 6);
    const path = home + '?view=calendar';
    const calendar = backend + '/api/v3' + home + '/me/calendar';
    const tab = (current: Page) => current.getByRole('link', { name: '公會行事曆' });
    const booking = (current: Page) =>
      current.getByRole('main').getByRole('button', { name: new RegExp(target) });
    const none = viewer.getByText('本週沒有 BOSS 預約。');
    // 實際重新載入文件，才能在 WebKit 核對回應的 CSP 標頭。
    await viewer.route(frontend + path, (route) => route.continue());
    await expect(tab(viewer)).toHaveCount(0);
    await viewer.getByRole('button', { name: '直接加入' }).click();
    await tab(viewer).click();
    await expect(none).toBeVisible();
    await tab(page).click();
    await expect(page.getByText('本週沒有 BOSS 預約。')).toBeVisible();
    await verifyPage(page);
    const at = Date.now() + 2 * 60 * 60 * 1000;
    await openRoom(page, other, {
      title: other,
      scheduled_at: new Date(at).toISOString(),
      slots: [{}, { is_open: true }],
    });
    const id = await openRoom(page, target, {
      title: target,
      scope: 'GUILD',
      guild_id: home.slice('/guilds/'.length),
      scheduled_at: new Date(at + 3 * 60 * 60 * 1000).toISOString(),
      slots: [{}, { is_open: true }],
    });
    try {
      // 不重新整理就出現。還沒入隊的成員看不到別人的預約，公開隊伍不列入。
      await expect(booking(page)).toContainText('星野凜', afterEvent);
      await expect(page.getByRole('main').getByText(other)).toHaveCount(0);
      await verifyPage(page);
      await expect(none).toBeVisible();
      await joinSecond(viewer.request, id);
      await expect(booking(viewer)).toContainText('雨音', afterEvent);
      await expect(booking(viewer)).toHaveCount(1);
      await verifyPage(viewer);
      await booking(viewer).click();
      await expect(viewer).toHaveURL('/parties/' + id);
      await expect(viewer.getByText('已入隊', { exact: true })).toBeVisible();

      await visit(viewer, path);
      await expect(booking(viewer)).toBeVisible();
      await closeRoom(page.request, id);
      await expect(booking(viewer)).toHaveCount(0, afterEvent);
      await expect(none).toBeVisible();
      // 換週後按下的按鈕會消失，焦點要移到另一個方向，才能直接再按回去。
      const next = viewer.getByRole('button', { name: '下一週' });
      const previous = viewer.getByRole('button', { name: '上一週' });
      if (isMobile) await next.tap();
      else await next.click();
      await expect(previous).toBeFocused();
      await expect(previous).toHaveCSS('outline-style', 'none');
      await previous.press('Enter');
      await expect(next).toBeFocused();
      await expect(next).toHaveCSS('outline-style', 'solid');
      await viewer.keyboard.press('Enter');
      await expect(previous).toBeFocused();
      await viewer.keyboard.press('Enter');
      await expect(none).toBeVisible();
      const left = await viewer.request.delete(backend + '/api/v3' + home + '/members/me', {
        headers: headers(),
      });
      expect(left.status()).toBe(204);
      await expect(viewer.getByRole('button', { name: '直接加入' })).toBeVisible(afterEvent);
      const denied = await viewer.request.get(calendar);
      expect(denied.status()).toBe(404);
      expect(await denied.json()).toMatchObject({ code: 'GUILD_NOT_FOUND' });
      await visit(viewer, path);
      await expect(viewer.getByRole('button', { name: '直接加入' })).toBeVisible();
      await expect(tab(viewer)).toHaveCount(0);
    } finally {
      await closeRooms();
    }
  });
});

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

test('@guild @guild-community @realtime 公告依置頂順序展開，幹部能刪除會長的公告但不能編輯內文', async ({
  page,
  browser,
}) => {
  test.slow();
  const name = '遠征' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (other, home) => {
    const board = home + '/announcements';
    const url = backend + '/api/v3' + board;
    const all = (viewer: Page) => viewer.getByRole('link', { name: '公會公告' });
    const add = (viewer: Page) => viewer.getByRole('button', { name: '新增公告' });
    const article = (viewer: Page) => viewer.getByRole('article', { name: '提早集合' });
    await expect(other.getByRole('button', { name: '直接加入' })).toBeVisible();
    await expect(all(other)).toHaveCount(0);
    await other.getByRole('button', { name: '直接加入' }).click();
    await all(other).click();
    await expect(other.getByText('目前沒有公會公告。')).toBeVisible();
    await expect(add(other)).toHaveCount(0);

    await all(page).click();
    await expect(page).toHaveURL(board);
    await add(page).click();
    const create = page.getByRole('dialog', { name: '新增公告' });
    await create.getByLabel('公告標題').fill('集合時間');
    await create.getByRole('textbox', { name: '公告內容' }).fill('晚上九點');
    await verifyPage(page);
    await create.getByRole('button', { name: '發布公告' }).click();
    await expect(create).toHaveCount(0);
    const original = other.getByRole('article', { name: '集合時間' });
    await expect(original.getByText('晚上九點')).toBeVisible(afterEvent);
    await expect(original.getByRole('button', { name: '刪除' })).toHaveCount(0);

    await page
      .getByRole('article', { name: '集合時間' })
      .getByRole('button', { name: '編輯' })
      .click();
    const edit = page.getByRole('dialog', { name: '編輯公告' });
    await edit.getByLabel('公告標題').fill('提早集合');
    const body = edit.getByRole('textbox', { name: '公告內容' });
    await expect(body).toHaveText('晚上九點');
    await body.fill('晚上八點半');
    await body.selectText();
    await edit.getByRole('button', { name: '粗體' }).click();
    await expect(body.locator('strong')).toHaveText('晚上八點半');
    await edit.getByRole('checkbox', { name: '置頂公告' }).check();
    await edit.getByRole('button', { name: '儲存變更' }).click();
    await expect(edit).toHaveCount(0);
    await expect(article(other).locator('strong')).toHaveText('晚上八點半', afterEvent);
    await expect(article(other).getByText('置頂', { exact: true })).toBeVisible();
    await expect(original).toHaveCount(0);
    await checkPolicy(page);

    const later = await page.request.post(url, {
      headers: headers(),
      data: {
        title: '攜帶物品',
        body_html: '<p>請自備補給品</p>',
      } satisfies components['schemas']['GuildCreateAnnouncementRequest'],
    });
    expect(later.status(), await later.text()).toBe(201);
    const second = other.getByRole('button', { name: '攜帶物品' });
    await expect(second).toHaveAttribute('aria-expanded', 'false', afterEvent);
    await second.click();
    await expect(second).toHaveAttribute('aria-expanded', 'true');
    await expect(other.getByText('請自備補給品')).toBeVisible();
    await expect(article(other).getByText('晚上八點半')).toBeVisible();
    await second.click();
    await expect(other.getByText('請自備補給品')).toHaveCount(0);
    await article(other).getByRole('button', { name: '提早集合' }).press('Tab');
    await expect(second).toBeFocused();
    await other.keyboard.press('Enter');
    await expect(second).toHaveAttribute('aria-expanded', 'true');
    await expect(other.getByText('請自備補給品')).toBeVisible();
    await other.keyboard.press('Space');
    await expect(second).toHaveAttribute('aria-expanded', 'false');
    await expect(other.getByText('請自備補給品')).toHaveCount(0);
    await expect(second).toBeFocused();
    await expect(other).toHaveURL(board);
    await page.getByRole('link', { name: '公會介紹' }).click();
    await expect(page.getByRole('heading', { name: '主要成員' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('article')).toHaveCount(0);
    await all(page).click();
    await expect(article(page).locator('strong')).toHaveText('晚上八點半');
    await expect(page.getByRole('main').getByRole('article')).toHaveCount(2);
    await verifyPage(page);

    await openMembers(page, home);
    await member(page, '雨音').getByRole('button', { name: '升為幹部' }).click();
    await expect(add(other)).toBeVisible(afterEvent);
    await expect(article(other).getByRole('button', { name: '編輯' })).toHaveCount(0);
    await expect(article(other).getByRole('button', { name: '取消置頂' })).toBeEnabled();
    await verifyPage(other);
    await all(page).click();
    await expect(article(page)).toBeVisible();
    const remove = article(other).getByRole('button', { name: '刪除' });
    await remove.click();
    const confirm = other.getByRole('dialog', { name: '刪除公告' });
    await expect(confirm).toContainText('確定要刪除「提早集合」嗎？');
    await expect(confirm).toContainText('刪除後無法復原。');
    await verifyPage(other);
    await confirm.getByRole('button', { name: '取消' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(article(other).locator('strong')).toHaveText('晚上八點半');
    await remove.click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '刪除公告' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(article(other)).toHaveCount(0);
    await expect(page.getByText('請自備補給品')).toBeVisible(afterEvent);
    await expect(article(page)).toHaveCount(0);
    const remaining = (await (
      await page.request.get(url)
    ).json()) as components['schemas']['PageGuildAnnouncementResponse'];
    expect(remaining.items.map(({ title }) => title)).toEqual(['攜帶物品']);
  });
});

test('@guild @guild-community @realtime 幹部降職後再升任，必須重新確認才能刪除公告', async ({
  page,
  browser,
}) => {
  const name = '晨曦' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (other, home) => {
    const board = home + '/announcements';
    const url = backend + '/api/v3' + board;
    const posted = await page.request.post(url, {
      headers: headers(),
      data: {
        title: '報到時間',
        body_html: '<p>請在晚上七點前報到</p>',
      } satisfies components['schemas']['GuildCreateAnnouncementRequest'],
    });
    expect(posted.status(), await posted.text()).toBe(201);
    await openMembers(page, home);
    await other.getByRole('button', { name: '直接加入' }).click();
    await other.getByRole('link', { name: '公會公告' }).click();
    const article = other.getByRole('article', { name: '報到時間' });
    const remove = article.getByRole('button', { name: '刪除' });
    const confirm = other.getByRole('dialog', { name: '刪除公告' });
    await expect(article).toBeVisible();
    await expect(remove).toHaveCount(0);
    const officer = member(page, '雨音');
    await officer.getByRole('button', { name: '升為幹部' }).click();
    await expect(remove).toBeEnabled(afterEvent);
    await remove.click();
    await expect(confirm).toContainText('確定要刪除「報到時間」嗎？');
    await expect(officer.getByRole('button', { name: '降為成員' })).toBeEnabled(afterEvent);
    await officer.getByRole('button', { name: '降為成員' }).click();
    await expect(confirm).toHaveCount(0, afterEvent);
    await expect(article.getByText('請在晚上七點前報到')).toBeVisible(afterEvent);
    await expect(other.getByRole('button', { name: '新增公告' })).toHaveCount(0);
    await expect(remove).toHaveCount(0);
    await expect(officer.getByText('成員', { exact: true })).toBeVisible(afterEvent);
    await expect(officer.getByRole('button', { name: '升為幹部' })).toBeEnabled(afterEvent);
    await officer.getByRole('button', { name: '升為幹部' }).click();
    await expect(remove).toBeEnabled(afterEvent);
    await expect(confirm).toHaveCount(0);
    await expect(other).toHaveURL(board);
    await remove.click();
    await expect(confirm).toContainText('確定要刪除「報到時間」嗎？');
    await confirm.getByRole('button', { name: '刪除公告' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(article).toHaveCount(0);
    await expect(other.getByText('目前沒有公會公告。')).toBeVisible(afterEvent);
  });
});

async function checkChatHeader(page: Page, title: string, place: '大廳' | '公會') {
  const panel = page.getByRole('complementary', { name: '社群' });
  const chats = panel.getByRole('list', { name: '聊天室' });
  await expect(chats.getByRole('button', { name: title, exact: true })).toHaveAttribute(
    'aria-current',
    'true',
  );
  const log = panel.getByRole('log', { name: place + '聊天訊息' });
  await expect(log).toBeVisible();
  // 螢幕閱讀器可保留標題，切換清單與訊息之間不應再佔一列。
  const heights = await panel
    .getByRole('heading')
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
  expect(heights.every((height) => height <= 1)).toBe(true);
  const bottom = await chats.evaluate((element) => element.getBoundingClientRect().bottom);
  expect(
    (await log.evaluate((element) => element.getBoundingClientRect().top)) - bottom,
  ).toBeLessThan(24);
  await expect(panel.getByText('看公會', { exact: true })).toHaveCount(0);
  await expect(panel.getByText(/公會聊天.*近 7 天/)).toHaveCount(0);
}

test('@guild @guild-community @realtime 公會首頁保留大廳對話，手動切換才顯示公會訊息，被移除後清除對話', async ({
  page,
  browser,
  isMobile,
}) => {
  test.slow();
  const name = '月光' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (other, home) => {
    const showChat = async (viewer: Page) => {
      if (isMobile)
        await viewer.getByRole('navigation').getByRole('button', { name: /聊天$/ }).click();
    };
    const showHome = async (viewer: Page) => {
      if (isMobile)
        await viewer
          .getByRole('navigation')
          .getByRole('button', { name: '公會', exact: true })
          .click();
      await expect(viewer).toHaveURL(home);
    };
    const shortcut = (viewer: Page) =>
      viewer.getByRole('main').getByRole('button', { name: '公會聊天', exact: true });
    const lobby = (viewer: Page) => viewer.getByRole('textbox', { name: '傳訊息到大廳' });
    const guild = (viewer: Page) => viewer.getByRole('textbox', { name: '傳訊息到公會' });
    const room = (viewer: Page) =>
      viewer.getByRole('list', { name: '聊天室' }).getByRole('button', { name });
    const log = (viewer: Page) => viewer.getByRole('log', { name: '公會聊天訊息' });
    await expect(other.getByRole('button', { name: '直接加入' })).toBeVisible();
    await expect(shortcut(other)).toHaveCount(0);
    await other.getByRole('button', { name: '直接加入' }).click();
    await expect(other.getByRole('navigation', { name: '公會功能' })).toBeVisible(afterEvent);
    await expect(shortcut(other)).toHaveCount(0);
    await expect(shortcut(page)).toHaveCount(0);
    await showChat(page);
    await expect(room(page)).toBeVisible();
    await checkChatHeader(page, '大廳聊天', '大廳');
    await lobby(page).fill('大廳草稿');
    await showChat(other);
    await expect(room(other)).toBeVisible(afterEvent);
    await checkChatHeader(other, '大廳聊天', '大廳');
    await showHome(other);
    await expect(shortcut(other)).toHaveCount(0);
    await showChat(other);
    await checkChatHeader(other, '大廳聊天', '大廳');
    await room(other).click();
    await checkChatHeader(other, name, '公會');
    const first = '洞口集合' + crypto.randomUUID().slice(0, 6);
    await guild(other).fill(first + '\n<b>攜帶補給</b>');
    await other.getByRole('button', { name: '送出', exact: true }).click();
    await expect(log(other).getByRole('time')).toBeVisible(afterEvent);
    await expect(log(other).getByRole('separator')).toHaveCount(1);
    await expect(room(page)).toHaveAccessibleName(/1 則未讀$/, afterEvent);
    await expect(lobby(page)).toHaveValue('大廳草稿');
    await expect(page.getByRole('log', { name: '大廳聊天訊息' })).not.toContainText(first);
    await room(page).click();
    await checkChatHeader(page, name, '公會');
    const message = log(page).getByRole('listitem').filter({ hasText: first });
    await expect(message).toContainText('<b>攜帶補給</b>');
    await expect(message.locator('br')).toHaveCount(1);
    await expect(message.locator('b')).toHaveCount(0);
    await expect(message.getByRole('button', { name: /tag/ })).toHaveCount(0);
    await expect(log(page).getByRole('separator')).toHaveCount(1);
    await expect(log(page).getByRole('separator')).toHaveText(/^(今天|昨天)$/);
    await verifyPage(page);
    await verifyPage(other);
    await page
      .getByRole('list', { name: '聊天室' })
      .getByRole('button', { name: '大廳聊天' })
      .click();
    await expect(lobby(page)).toHaveValue('大廳草稿');
    await showHome(page);
    await openMembers(page, home);
    await expect(shortcut(page)).toHaveCount(0);
    await guild(other).fill('未送出的公會草稿');
    await member(page, '雨音').getByRole('button', { name: '移除' }).click();
    await page
      .getByRole('dialog', { name: '移除成員' })
      .getByRole('button', { name: '確認移除' })
      .click();
    await expect(lobby(other)).toBeVisible(afterEvent);
    await expect(room(other)).toHaveCount(0);
    await expect(other.getByText(first, { exact: false })).toHaveCount(0);
    await expect(
      other.getByRole('textbox', { name: '傳訊息到公會', includeHidden: true }),
    ).toHaveCount(0);
    await showHome(other);
    await expect(other.getByRole('button', { name: '直接加入' })).toBeVisible(afterEvent);
    await expect(shortcut(other)).toHaveCount(0);
    await expect(other.getByRole('link', { name: '公會公告' })).toHaveCount(0);
  });
});

test('@guild @guild-community @realtime 跨聊天室未讀分開計算，切回公會介紹後保留聊天草稿', async ({
  page,
  browser,
  isMobile,
}) => {
  test.slow();
  const name = '流星' + crypto.randomUUID().slice(0, 8);
  const title = '炎魔' + crypto.randomUUID().slice(0, 8);
  const id = await openRoom(page, '殘暴炎魔', {
    title,
    slots: [{}, { is_open: true }, { is_open: true }],
  });
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (other, home) => {
    const navigation = (viewer: Page) => viewer.getByRole('navigation', { name: '主要導覽' });
    const chat = (viewer: Page) => navigation(viewer).getByRole('button', { name: /聊天$/ });
    const room = (viewer: Page, label: string) =>
      viewer.getByRole('list', { name: '聊天室' }).getByRole('button', { name: label });
    const intro = page.getByRole('link', { name: '公會介紹' });
    const members = page.getByRole('heading', { name: '主要成員' });
    const party = room(page, title);
    const guild = room(page, name);
    const send = other.getByRole('button', { name: '送出', exact: true });
    await other.getByRole('button', { name: '直接加入' }).click();
    await expect(other.getByRole('navigation', { name: '公會功能' })).toBeVisible(afterEvent);
    await intro.click();
    await expect(members).toBeVisible();
    await expect(page).toHaveURL(home + '?view=intro');
    if (isMobile) await expect(chat(page)).toHaveAccessibleName('聊天');

    await visit(other, '/parties/' + id);
    await other.getByRole('button', { name: '加入隊伍，第 2 席' }).click();
    await expect(other.getByText('已入隊')).toBeVisible();
    if (isMobile) await chat(other).click();
    await other.getByRole('textbox', { name: '傳訊息到隊伍' }).fill('隊伍已集合');
    await send.click();
    if (isMobile) await expect(chat(page)).toHaveAccessibleName(/^1 則未讀/, afterEvent);
    else await expect(party).toHaveAccessibleName(/1 則未讀$/, afterEvent);
    await room(other, name).click();
    const sent = other.getByRole('log', { name: '公會聊天訊息' }).getByRole('time');
    for (let i = 1; i <= 4; i++) {
      await other.getByRole('textbox', { name: '傳訊息到公會' }).fill('報到第' + String(i) + '位');
      await send.click();
      await expect(sent).toHaveCount(i, afterEvent);
    }

    await expect(members).toBeVisible();
    if (isMobile) {
      await expect(chat(page)).toHaveAccessibleName(/^5 則未讀/, afterEvent);
      await chat(page).click();
    }
    await expect(party).toHaveAccessibleName(/1 則未讀$/);
    await expect(guild).toHaveAccessibleName(/4 則未讀$/, afterEvent);
    await guild.click();
    await expect(page.getByRole('log', { name: '公會聊天訊息' }).getByRole('time')).toHaveCount(4);
    await expect(guild).toHaveAccessibleName(name);
    await expect(party).toHaveAccessibleName(/1 則未讀$/);
    const input = page.getByRole('textbox', { name: '傳訊息到公會' });
    await input.fill('再帶一份材料');
    if (isMobile) {
      await expect(chat(page)).toHaveAccessibleName(/^1 則未讀/);
      await navigation(page).getByRole('button', { name: '公會', exact: true }).click();
    } else await room(page, '大廳聊天').click();
    await expect(page).toHaveURL(home + '?view=intro');
    await expect(intro).toHaveAttribute('aria-current', 'page');
    await expect(members).toBeVisible();
    if (isMobile) await chat(page).click();
    else await guild.click();
    await expect(guild).toHaveAttribute('aria-current', 'true');
    await expect(input).toHaveValue('再帶一份材料');
    await expect(party).toHaveAccessibleName(/1 則未讀$/);
    await verifyPage(page);
  });
});

test('@guild @guild-community 首次開啟設定須等已加入清單核對後才能編輯或解散', async ({
  page,
  context,
}) => {
  const name = '風鈴' + crypto.randomUUID().slice(0, 8);
  const guild = await createGuild(context, { name, join_mode: 'OPEN' });
  const main = page.getByRole('main');
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route(
    (url) => url.pathname === '/api/v3/me/guilds',
    async (route) => {
      waiting = true;
      await gate;
      await route.continue();
    },
  );
  const form = main.getByRole('form', { name: '公會設定' });
  const disband = main.getByRole('button', { name: '解散公會' });
  try {
    const detail = page.waitForResponse(guilds + '/' + guild.id);
    await visit(page, '/guilds/' + guild.id + '?view=settings');
    expect((await detail).ok()).toBe(true);
    await expect.poll(() => waiting).toBe(true);
    await expect(main.getByText('正在讀取公會…')).toBeAttached();
    await expect(form).toHaveCount(0);
    await expect(disband).toHaveCount(0);
  } finally {
    release?.();
  }
  await expect(form.getByLabel('公會名稱')).toHaveValue(name);
  await form.getByLabel('公會介紹').fill('週末集合');
  await expect(form.getByRole('button', { name: '儲存' })).toBeEnabled();
  await expect(disband).toBeEnabled();
  await verifyPage(page);
});

test('@guild @guild-community @realtime 同一會籍重連後繼續編輯公會設定，遺失回應時核對原請求', async ({
  page,
  context,
}) => {
  const name = '銀杏' + crypto.randomUUID().slice(0, 8);
  const guild = await createGuild(context, { name, join_mode: 'OPEN' });
  const url = guilds + '/' + guild.id;
  await visit(page, '/guilds/' + guild.id);
  const main = page.getByRole('main');
  await main.getByRole('link', { name: '公會設定' }).click();
  const form = main.getByRole('form', { name: '公會設定' });
  const description = form.getByLabel('公會介紹');
  await description.fill('週六出發');
  await context.setOffline(true);
  await expect(form.getByRole('status').filter({ hasText: '目前離線' })).toBeVisible();
  await expect(description).toBeDisabled();
  await context.setOffline(false);
  await expect(description).toBeEnabled(afterEvent);
  await expect(description).toHaveValue('週六出發');
  const draft = '週六出發，晚上八點見';
  await description.fill(draft);
  const writes: { key: string | undefined; body: string | null }[] = [];
  await page.route(url, async (route) => {
    const request = route.request();
    if (request.method() !== 'PATCH') return route.continue();
    writes.push({ key: request.headers()['idempotency-key'], body: request.postData() });
    if (writes.length > 1) return route.continue();
    const response = await route.fetch();
    expect(response.ok(), await response.text()).toBe(true);
    return route.abort();
  });
  await form.getByRole('button', { name: '儲存' }).click();
  const verify = form.getByRole('button', { name: '核對結果' });
  await expect(verify).toBeEnabled(afterEvent);
  await expect(description).toBeDisabled();
  await expect(description).toHaveValue(draft);
  expect(writes).toHaveLength(1);
  expect(writes[0]?.key).toBeTruthy();
  await verify.click();
  await expect(form).toHaveCount(0);
  await main.getByRole('link', { name: '公會介紹' }).click();
  await expect(main.getByText(draft, { exact: true })).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[1]).toEqual(writes[0]);
  await verifyPage(page);
});

test('@guild @guild-community @realtime 聊天重連後會籍讀取中斷可手動重試，同一會籍保留草稿', async ({
  page,
  context,
  isMobile,
}) => {
  const name = '白樺' + crypto.randomUUID().slice(0, 8);
  await createGuild(context, { name, join_mode: 'OPEN' });
  await visit(page, '/');
  if (isMobile) await page.getByRole('navigation').getByRole('button', { name: /聊天$/ }).click();
  const panel = page.getByRole('complementary', { name: '社群' });
  const room = panel.getByRole('button', { name });
  const input = panel.getByRole('textbox', { name: '傳訊息到公會' });
  await room.click();
  await input.fill('恢復後再送');

  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: '目前離線' })).toBeVisible();
  let fail = true;
  await page.route(
    (url) => url.pathname === '/api/v3/me/guilds',
    (route) => (fail ? route.abort() : route.continue()),
  );
  await context.setOffline(false);
  const notice = panel.getByText('無法取得已加入的公會。');
  await expect(notice).toBeVisible({ timeout: 15_000 });
  await expect(input).toBeHidden();
  await expect(room).toBeHidden();
  const retry = panel.getByRole('button', { name: '重試', exact: true });
  await expect(retry).toBeEnabled(afterEvent);
  await expect(retry).toBeInViewport();
  fail = false;
  await retry.click();
  await expect(notice).toBeHidden();
  await expect(room).toHaveAttribute('aria-current', 'true');
  await expect(input).toHaveValue('恢復後再送');
  await verifyPage(page);
});

test('@guild @guild-community @realtime 離線時從另一裝置離會再加入，丟棄原離會確認和聊天草稿', async ({
  page,
  browser,
  isMobile,
}) => {
  test.slow();
  const name = '晴空' + crypto.randomUUID().slice(0, 8);
  await withApplicant(browser, page, { name, join_mode: 'OPEN' }, async (viewer, home) => {
    await viewer.getByRole('button', { name: '直接加入' }).click();
    await openMembers(viewer, home);
    const nav = viewer.getByRole('navigation', { name: '主要導覽' });
    const room = viewer.getByRole('list', { name: '聊天室' }).getByRole('button', { name });
    const input = viewer.getByRole('textbox', { name: '傳訊息到公會' });
    const chat = nav.getByRole('button', { name: /聊天$/ });
    if (isMobile) await chat.click();
    await room.click();
    await input.fill('上一次入會的草稿');
    if (isMobile) await nav.getByRole('button', { name: '公會', exact: true }).click();
    const leave = viewer.getByRole('button', { name: '離開公會' });
    await leave.click();
    const dialog = viewer.getByRole('dialog', { name: '離開公會' });
    const confirm = dialog.getByRole('button', { name: '確認離開' });
    await expect(confirm).toBeEnabled();

    const context = viewer.context();
    const remote = await browser.newContext({ storageState: await context.storageState() });
    try {
      await context.setOffline(true);
      await expect(confirm).toBeDisabled();
      const url = backend + '/api/v3' + home;
      const left = await remote.request.delete(url + '/members/me', { headers: headers() });
      expect(left.status(), await left.text()).toBe(204);
      const joined = await remote.request.post(url + '/join-requests', {
        headers: headers(),
        data: {} satisfies components['schemas']['GuildJoinGuildRequest'],
      });
      expect(joined.status(), await joined.text()).toBe(201);
      expect(await joined.json()).toMatchObject({ status: 'JOINED' });
    } finally {
      await context.setOffline(false);
      await remote.close();
    }

    await expect(dialog).toHaveCount(0, afterEvent);
    await expect(leave).toBeEnabled(afterEvent);
    await expect(viewer).toHaveURL(home + '/members');
    if (isMobile) await chat.click();
    await expect(viewer.getByRole('textbox', { name: '傳訊息到大廳' })).toBeVisible(afterEvent);
    await room.click();
    await expect(input).toHaveValue('');
    await verifyPage(viewer);
  });
});

test('@guild @guild-community @realtime 公會聊天載入較早的訊息失敗，重試後保留閱讀位置', async ({
  page,
  context,
  isMobile,
}) => {
  test.slow();
  const name = '晚風' + crypto.randomUUID().slice(0, 8);
  const { id } = await createGuild(context, { name, join_mode: 'OPEN' });
  const log = page.getByRole('log', { name: '公會聊天訊息' });
  async function enter() {
    await visit(page, '/guilds/' + id);
    if (isMobile) await page.getByRole('navigation').getByRole('button', { name: /聊天$/ }).click();
    await page.getByRole('list', { name: '聊天室' }).getByRole('button', { name }).click();
    await expect(log).toBeVisible();
  }
  await enter();
  const input = page.getByRole('textbox', { name: '傳訊息到公會' });
  for (let i = 1; i <= 21; i++) {
    await input.fill('出團紀錄第' + String(i) + '則');
    await page.getByRole('button', { name: '送出', exact: true }).click();
    await expect(log.getByRole('time')).toHaveCount(i, { timeout: 10_000 });
  }
  await enter();
  await expect(log.getByRole('time')).toHaveCount(20);
  await expect(log.getByRole('button', { name: '載入較早的訊息' })).toBeVisible();
  // 只中斷往前翻頁的請求，初次讀取與手動重試都使用後端實際傳回的紀錄。
  let fail = true;
  await page.route(
    (url) =>
      url.pathname === '/api/v3/guilds/' + id + '/messages' && url.searchParams.has('cursor'),
    (route) => (fail ? route.abort() : route.continue()),
  );
  await log.evaluate((element) => {
    element.scrollTop = 0;
  });
  const retry = page.getByRole('button', { name: '重試', exact: true });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  const anchor = log.getByRole('listitem').filter({ hasText: '出團紀錄第2則' });
  const position = () =>
    anchor.evaluate((row) => {
      const box = row.closest('[role="log"]');
      if (!box) throw new Error('找不到訊息清單');
      return row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    });
  await expect(anchor).toBeInViewport();
  const before = await position();
  fail = false;
  await retry.click();
  await expect(log.getByRole('time')).toHaveCount(21);
  await expect(log.getByText('出團紀錄第1則')).toHaveCount(1);
  await expect.poll(async () => Math.abs((await position()) - before)).toBeLessThanOrEqual(1);
  await expect(anchor).toBeInViewport();
  await verifyPage(page);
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
