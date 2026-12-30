import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { notifySessionChanged } from '../../../shared/api';
import { advance, button, openApp } from '../../../mocks/app';
import { FakeSocket } from '../../../mocks/fake-socket';
import { reconnect } from '../../../mocks/chat';
import {
  base,
  created,
  guest,
  member,
  otherAccount,
  pendingResponse,
  problem,
  serveMember,
} from '../../identity/fixtures';
import type { components } from '../../../contract/openapi.gen';

const first = {
  id: '01a23ecd-c647-7234-ba54-08e800177691',
  name: '楓之港',
  description_html: '&lt;b&gt;早安&lt;/b&gt;',
  capacity: 90,
  min_level: 150,
  icon_version: null,
  created_at: '2026-12-19T10:00:00Z',
  updated_at: '2026-12-20T10:00:00Z',
  join_mode: 'OPEN',
  member_count: 42,
} satisfies components['schemas']['GuildSummaryResponse'];
const second = {
  ...first,
  id: '01a23ecd-c647-7234-ba54-08e800177692',
  name: '藍色小鎮',
  description_html: null,
  join_mode: 'PASSWORD',
} satisfies components['schemas']['GuildSummaryResponse'];
const mine = {
  ...first,
  my_role: 'OFFICER',
  joined_at: '2026-12-20T10:00:00Z',
} satisfies components['schemas']['GuildMyGuildItem'];
const home = {
  ...first,
  created_by: null,
  my_role: null,
  officers: [
    {
      account_id: '01a23ecd-c647-7234-ba54-08e800177651',
      role: 'OFFICER',
      display_name: '月亮',
      player_code: null,
      joined_at: mine.joined_at,
    },
    {
      account_id: member.account.id,
      role: 'LEADER',
      display_name: '小星星',
      player_code: 'AB123456',
      joined_at: mine.joined_at,
    },
  ],
} satisfies components['schemas']['GuildDetailResponse'];

const directory = base + '/guilds';
const path = '/guilds/' + first.id;
const cards = () => within(screen.getByRole('main'));

function enabledVerification() {
  return waitFor(() => {
    const check = button('核對結果');
    expect(check.matches(':enabled')).toBe(true);
    return check;
  });
}

function dialogRetry() {
  return waitFor(() => within(screen.getByRole('dialog')).getByRole('button', { name: '重試' }));
}

function page(items: unknown[], next_cursor: string | null = null) {
  return HttpResponse.json({ items, next_cursor });
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')),
    http.get(directory, () => page([first, second])),
    http.get(base + '/me/guilds', () => page([mine])),
    http.get(base + path, () => HttpResponse.json(home)),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('公會列表', () => {
  it('會籍背景重讀失敗，再按重試只顯示讀取中，不在探索列出已加入的公會', async () => {
    serveMember();
    const { client } = await openApp('/guilds');
    await cards().findByText('已加入');
    expect(cards().getByRole('button', { name: /楓之港/ }).textContent).toContain('幹部');
    await cards().findByRole('button', { name: /藍色小鎮/ });
    server.use(
      http.get(base + '/me/guilds', () => problem(400, 'REQUEST_VALIDATION_FAILED'), {
        once: true,
      }),
    );
    await act(() => client.invalidateQueries({ queryKey: ['guild', 'mine'] }));
    const retry = await screen.findByRole('button', { name: '重試' });
    const delayed = pendingResponse();
    server.use(http.get(base + '/me/guilds', () => delayed.promise, { once: true }));
    fireEvent.click(retry);
    await screen.findByText('正在讀取公會…');
    expect(cards().queryByRole('button', { name: /楓之港/ })).toBeNull();
    delayed.resolve(page([mine]));
    await screen.findByRole('heading', { name: /已加入/ });
    expect(cards().getByRole('button', { name: /楓之港/ }).textContent).toContain('幹部');
    expect(cards().getByRole('button', { name: /藍色小鎮/ })).toBeTruthy();
  });
  it('已加入的公會限流時分頁通知後保留倒數，不自動重讀', async () => {
    serveMember();
    const limited = vi.fn(() => {
      const response = problem(429, 'REQUEST_RATE_LIMITED');
      response.headers.set('Retry-After', '60');
      return response;
    });
    server.use(http.get(base + '/me/guilds', limited));
    await openApp('/guilds');
    await screen.findByRole('button', { name: /秒後可重試/ });
    const reread = pendingResponse();
    server.use(http.get(base + '/me', () => reread.promise, { once: true }));
    act(() => {
      notifySessionChanged();
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /秒後可重試/ })).toBeNull();
    });
    reread.resolve(HttpResponse.json(member));
    await screen.findByRole('button', { name: /秒後可重試/ });
    expect(limited).toHaveBeenCalledOnce();
  });
  it.each(['已加入', '詳情', '詳情 503'])(
    '%s 讀取限流後切換頁面再回來，仍有倒數且不再請求',
    async (section) => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
      serveMember();
      const limited = vi.fn(() => {
        const response =
          section === '詳情 503'
            ? problem(503, 'SYSTEM_INTERNAL_ERROR')
            : problem(429, 'REQUEST_RATE_LIMITED');
        response.headers.set('Retry-After', '60');
        return response;
      });
      const mineOnly = section === '已加入';
      server.use(http.get(mineOnly ? base + '/me/guilds' : base + path, limited));
      const { router, client } = await openApp(mineOnly ? '/guilds' : path);
      await screen.findByRole('button', { name: /秒後可重試/ });
      const started = Date.now();
      await advance(20000);
      await act(() =>
        router.navigate(
          mineOnly ? { to: '/guilds/$guildId', params: { guildId: first.id } } : { to: '/guilds' },
        ),
      );
      await screen.findByRole('heading', { name: mineOnly ? '主要成員' : '探索公會' });
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
      });
      await act(() =>
        router.navigate(
          mineOnly ? { to: '/guilds' } : { to: '/guilds/$guildId', params: { guildId: first.id } },
        ),
      );
      await screen.findByRole('button', { name: /秒後可重試/ });
      expect(limited).toHaveBeenCalledOnce();
      expect(screen.queryByText('正在讀取公會…')).toBeNull();
      await advance(57000 - (Date.now() - started));
      const countdown = button(/秒後可重試/);
      expect(countdown.disabled).toBe(true);
      expect(Number(countdown.textContent.split(' ')[0])).toBeLessThanOrEqual(4);
      fireEvent.click(countdown);
      await advance(3500);
      const retry = button('重試');
      expect(retry.disabled).toBe(false);
      expect(limited).toHaveBeenCalledOnce();
      server.use(
        http.get(mineOnly ? base + '/me/guilds' : base + path, () =>
          mineOnly ? page([mine]) : HttpResponse.json(home),
        ),
      );
      fireEvent.click(retry);
      await screen.findByRole('heading', { name: mineOnly ? /已加入/ : '主要成員' });
      expect(screen.queryByRole('button', { name: '重試' })).toBeNull();
    },
  );
  it('建立前確認身分遇到限流，收起會籍和表單並在視窗內倒數', async () => {
    serveMember();
    const posted = vi.fn(() => HttpResponse.json(home));
    await openApp('/guilds');
    await screen.findByRole('heading', { name: /已加入/ });
    fireEvent.click(button('建立公會'));
    fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '這筆不能送' } });
    server.use(
      http.get(base + '/me', () => {
        const response = problem(429, 'REQUEST_RATE_LIMITED');
        response.headers.set('Retry-After', '45');
        return response;
      }),
      http.post(directory, posted),
    );
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '建立公會' }));
    const retry = await waitFor(() =>
      within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
        name: /秒後可重試/,
      }),
    );
    expect(retry.disabled).toBe(true);
    expect(screen.queryByDisplayValue('這筆不能送')).toBeNull();
    expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
    expect(posted).not.toHaveBeenCalled();
  });

  it('建立結果待核對時發生分頁通知，重讀失敗可在原視窗重試並保留原鍵', async () => {
    serveMember();
    const sent: (string | null)[] = [];
    server.use(
      http.post(directory, ({ request }) => {
        sent.push(request.headers.get('Idempotency-Key'));
        return sent.length === 1 ? HttpResponse.error() : HttpResponse.json(home, { status: 201 });
      }),
    );
    const { client } = await openApp('/guilds');
    await screen.findByRole('heading', { name: /已加入/ });
    fireEvent.click(button('建立公會'));
    fireEvent.change(await screen.findByLabelText('公會名稱'), {
      target: { value: '待核對的名字' },
    });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '建立公會' }));
    await screen.findByRole('button', { name: '核對結果' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    server.use(
      http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    act(() => {
      notifySessionChanged();
    });
    const retry = await dialogRetry();
    expect(screen.queryByDisplayValue('待核對的名字')).toBeNull();
    fireEvent.click(retry);
    fireEvent.click(await enabledVerification());
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[0]).toBeTruthy();
    expect(sent[1]).toBe(sent[0]);
  });
  it('身分重讀失敗時隱藏會籍與建立草稿，同一會員重試後能接續', async () => {
    serveMember();
    const { client } = await openApp('/guilds');
    await screen.findByRole('heading', { name: /已加入/ });
    fireEvent.click(button('建立公會'));
    fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '今晚集合' } });
    server.use(
      http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
    });
    expect(screen.queryByDisplayValue('今晚集合')).toBeNull();
    fireEvent.click(await dialogRetry());
    await screen.findByDisplayValue('今晚集合');
    expect(await screen.findByRole('heading', { name: /已加入/ })).toBeTruthy();
  });

  it('漏收登出通知，會籍回應不可存入原會員的快取', async () => {
    const { state } = serveMember();
    server.use(
      http.get(base + '/me/guilds', () => {
        state.signedIn = false;
        return page([mine]);
      }),
    );
    const { client } = await openApp('/guilds');
    await waitFor(() => {
      expect(client.getQueryData(['identity', 'me'])).toBeNull();
    });
    expect(client.getQueryData(['guild', 'mine', member.account.id])).toBeUndefined();
    expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
  });
  it('未登入可探索，公會介紹保留純文字，不顯示上限或等級，建立前先登入', async () => {
    await openApp('/guilds');
    const card = await cards().findByRole('button', { name: /楓之港/ });
    expect(card.querySelector('img')?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(card.textContent).toContain('<b>早安</b>');
    expect(card.textContent).toContain('42 位');
    expect(card.textContent).toContain('開放');
    expect(card.textContent).not.toMatch(/90|150/);
    expect(cards().getByRole('button', { name: /藍色小鎮/ }).textContent).toContain('需密碼');
    expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
    fireEvent.click(button('建立公會'));
    expect(await screen.findByRole('dialog', { name: '快速登入' })).toBeTruthy();
  });
  it.each([
    { actor: guest, title: '成為會員' },
    { actor: otherAccount, title: '身分已變更' },
  ])('未登入按建立公會，訪客建角後核對身分再顯示「$title」', async ({ actor, title }) => {
    server.use(
      http.get(base + '/catalog/job-classes', () =>
        HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
      ),
      http.post(base + '/guest-sessions', () => {
        server.use(http.get(base + '/me', () => HttpResponse.json(actor)));
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    await openApp('/guilds');
    await cards().findByRole('button', { name: /楓之港/ });
    fireEvent.click(button('建立公會'));
    fireEvent.click(await screen.findByRole('button', { name: /訪客登入/ }));
    const form = within(await screen.findByRole('dialog', { name: '建立角色' }));
    await form.findByRole('option', { name: '初心者' });
    fireEvent.change(form.getByLabelText('角色名稱'), { target: { value: '雨音' } });
    fireEvent.change(form.getByLabelText('職業'), { target: { value: '0' } });
    fireEvent.change(form.getByLabelText('等級'), { target: { value: '1' } });
    await waitFor(() => {
      expect(button('建立角色').disabled).toBe(false);
    });
    fireEvent.click(button('建立角色'));
    await screen.findByRole('dialog', { name: title });
    expect(screen.queryByLabelText('公會名稱')).toBeNull();
  });
  it('首次讀取身分時按建立公會，確認是訪客後開啟升級視窗', async () => {
    const gate = pendingResponse();
    server.use(http.get(base + '/me', () => gate.promise, { once: true }));
    await openApp('/guilds');
    fireEvent.click(await screen.findByRole('button', { name: '建立公會' }));
    expect(screen.queryByLabelText('公會名稱')).toBeNull();
    gate.resolve(HttpResponse.json(guest));
    expect(await screen.findByRole('dialog', { name: '成為會員' })).toBeTruthy();
    expect(screen.queryByLabelText('公會名稱')).toBeNull();
  });
  it('訪客沒有本人清單，建立前先升級', async () => {
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    await openApp('/guilds');
    await cards().findByRole('button', { name: /藍色小鎮/ });
    expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
    fireEvent.click(button('建立公會'));
    expect(await screen.findByRole('dialog', { name: '成為會員' })).toBeTruthy();
  });
  it('探索第一頁全是本人公會時讀下一頁，搜尋與篩選不影響本人清單', async () => {
    serveMember();
    server.use(
      http.get(directory, ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.get('q') === '龍王' && params.get('join_mode') === 'APPROVAL') return page([]);
        if (params.get('cursor') === 'next') return page([second]);
        return page([first], 'next');
      }),
    );
    await openApp('/guilds');
    await cards().findByRole('button', { name: /藍色小鎮/ });
    expect(cards().getByRole('button', { name: /楓之港/ }).textContent).toContain('幹部');
    expect(screen.getByRole('heading', { name: /已加入.*1/ })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: '搜尋公會名稱' }), {
      target: { value: ' 龍王 ' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: '加入方式' }), {
      target: { value: 'APPROVAL' },
    });
    await screen.findByText('沒有符合的公會。');
    expect(cards().getByRole('button', { name: /楓之港/ }).textContent).toContain('幹部');
    fireEvent.click(button('清除條件'));
    expect(await cards().findByRole('button', { name: /藍色小鎮/ })).toBeTruthy();
  });
  it('本人清單沒讀完時不顯示部分會籍，失敗後能重試', async () => {
    serveMember();
    let failed = true;
    server.use(
      http.get(base + '/me/guilds', ({ request }) => {
        if (!new URL(request.url).searchParams.has('cursor')) return page([mine], 'next');
        if (failed) return problem(400, 'REQUEST_VALIDATION_FAILED');
        return page([{ ...mine, ...second, my_role: 'MEMBER' }]);
      }),
    );
    await openApp('/guilds');
    await screen.findByText('無法取得公會。');
    expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
    failed = false;
    const retryPage = pendingResponse();
    server.use(http.get(base + '/me/guilds', () => retryPage.promise, { once: true }));
    fireEvent.click(button('重試'));
    await screen.findByText('正在讀取公會…');
    expect(cards().queryByRole('button', { name: /楓之港/ })).toBeNull();
    retryPage.resolve(page([mine], 'next'));
    await screen.findByRole('heading', { name: /已加入.*2/ });
    expect(cards().getByRole('button', { name: /藍色小鎮/ }).textContent).toContain('成員');
    expect(screen.getByText('目前沒有可探索的公會。')).toBeTruthy();
  });
  it('切換帳號會關閉建立中的表單，清除前一位會員的輸入', async () => {
    const { state } = serveMember();
    const { client } = await openApp('/guilds');
    await screen.findByRole('heading', { name: /已加入/ });
    fireEvent.click(button('建立公會'));
    fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '測試公會' } });
    state.me = {
      ...state.me,
      account: { ...state.me.account, id: '01a23ecd-c647-7234-ba54-08e800177652' },
    };
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    fireEvent.click(button('建立公會'));
    expect((await screen.findByLabelText<HTMLInputElement>('公會名稱')).value).toBe('');
  });
  it('搜尋超出字數時說明限制，不送截短的條件', async () => {
    await openApp('/guilds');
    await cards().findByRole('button', { name: /藍色小鎮/ });
    const input = screen.getByRole<HTMLInputElement>('searchbox', { name: '搜尋公會名稱' });
    fireEvent.change(input, { target: { value: '花'.repeat(65) } });
    await screen.findByText('公會名稱最多 64 字。');
    expect(input.value).toBe('花'.repeat(65));
  });
  it('下一頁失敗時保留已載入的公會，可重試', async () => {
    let failed = true;
    const more = pendingResponse();
    server.use(
      http.get(directory, ({ request }) => {
        if (!new URL(request.url).searchParams.has('cursor')) return page([first], 'next');
        return failed ? problem(400, 'REQUEST_VALIDATION_FAILED') : more.promise;
      }),
    );
    await openApp('/guilds');
    await screen.findByText('無法取得公會。');
    expect(cards().getByRole('button', { name: /楓之港/ })).toBeTruthy();
    failed = false;
    fireEvent.click(button('重試'));
    await screen.findByText('正在讀取公會…');
    expect(cards().getByRole('button', { name: /楓之港/ })).toBeTruthy();
    more.resolve(page([second]));
    await cards().findByRole('button', { name: /藍色小鎮/ });
    expect(cards().getByRole('button', { name: /楓之港/ })).toBeTruthy();
  });
  it('讀取中不當成清單為空，失敗時可以重試', async () => {
    const gate = pendingResponse();
    server.use(http.get(directory, () => gate.promise, { once: true }));
    await openApp('/guilds');
    expect(await screen.findByText('正在讀取公會…')).toBeTruthy();
    expect(screen.queryByText('沒有符合的公會。')).toBeNull();
    gate.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
    await screen.findByText('無法取得公會。');
    fireEvent.click(button('重試'));
    expect(await cards().findByRole('button', { name: /楓之港/ })).toBeTruthy();
  });
});

describe('公會首頁', () => {
  it.each(['chat', 'members', 'intro&view=settings', 'settings&view=settings'])(
    '會長直接開啟無效或重複的 view=%s 時回到預設公告',
    async (search) => {
      serveMember();
      const members = vi.fn(() => page([]));
      server.use(
        http.get(base + path, () => HttpResponse.json({ ...home, my_role: 'LEADER' })),
        http.get(base + path + '/members', members),
        http.get(base + path + '/join-requests', () => page([])),
      );
      await openApp(path + '?view=' + search);
      const navigation = within(await screen.findByRole('navigation', { name: '公會功能' }));
      expect(navigation.getByRole('link', { current: 'page' }).textContent).toBe('公告');
      await screen.findByRole('heading', { name: '公會公告' });
      expect(screen.queryByRole('form', { name: '公會設定' })).toBeNull();
      expect(members).not.toHaveBeenCalled();
    },
  );

  it('首次進入公會時詳情先確認會長，等已加入清單核對完才開放編輯及解散', async () => {
    serveMember();
    const list = pendingResponse();
    const mineRequest = vi.fn(async () => (await list.promise).clone());
    const membership = {
      ...mine,
      my_role: 'LEADER',
    } satisfies components['schemas']['GuildMyGuildItem'];
    server.use(
      http.get(base + path, () => HttpResponse.json({ ...home, my_role: membership.my_role })),
      http.get(base + '/me/guilds', mineRequest),
    );
    const { client } = await openApp(path + '?view=settings');
    try {
      await waitFor(() => {
        expect(client.getQueryData(['guild', 'detail', first.id, member.account.id])).toMatchObject(
          {
            my_role: 'LEADER',
          },
        );
        expect(mineRequest).toHaveBeenCalled();
      });
      expect(screen.queryByLabelText('公會名稱')).toBeNull();
      expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
    } finally {
      list.resolve(
        HttpResponse.json({
          items: [membership],
          next_cursor: null,
        } satisfies components['schemas']['PageGuildMyGuildItem']),
      );
    }
    await waitFor(() => {
      expect(client.getQueryData(['guild', 'mine', member.account.id])).toEqual([membership]);
      expect(client.isFetching()).toBe(0);
      expect(screen.getByRole('form', { name: '公會設定' })).toBeTruthy();
    });
    const name = screen.getByLabelText<HTMLInputElement>('公會名稱');
    expect(name.matches(':enabled')).toBe(true);
    fireEvent.change(name, { target: { value: '剛輸入的名稱' } });
    expect(name.value).toBe('剛輸入的名稱');
    expect(button('解散公會').disabled).toBe(false);
  });

  it.each(['設定草稿', '解散確認'])(
    '同一會籍重連保留%s，重新入會後即使仍是會長也要清除',
    async (view) => {
      serveMember();
      const membership = {
        ...mine,
        my_role: 'LEADER',
      } satisfies components['schemas']['GuildMyGuildItem'];
      const detail = vi.fn(() =>
        HttpResponse.json({
          ...home,
          my_role: membership.my_role,
          officers: home.officers.map((officer) =>
            officer.account_id === member.account.id
              ? { ...officer, joined_at: membership.joined_at }
              : officer,
          ),
        } satisfies components['schemas']['GuildDetailResponse']),
      );
      const write = vi.fn(() => HttpResponse.error());
      server.use(
        http.get(base + path, detail),
        http.get(base + '/me/guilds', () =>
          HttpResponse.json({
            items: [membership],
            next_cursor: null,
          } satisfies components['schemas']['PageGuildMyGuildItem']),
        ),
        http.delete(base + path, write),
        http.patch(base + path, write),
      );
      const { client } = await openApp(path);
      fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      act(() => {
        FakeSocket.last.accept();
      });
      function ready() {
        return waitFor(() => {
          expect(detail).toHaveBeenCalled();
          expect(client.getQueryData(['guild', 'mine', member.account.id])).toMatchObject([
            membership,
          ]);
          expect(client.isFetching()).toBe(0);
          expect(screen.getByRole('link', { name: '公會設定', current: 'page' })).toBeTruthy();
        });
      }
      await ready();
      fireEvent.change(await screen.findByLabelText('公會名稱'), {
        target: { value: '未儲存的新名稱' },
      });
      if (view === '解散確認') {
        fireEvent.click(button('解散公會'));
        await screen.findByRole('dialog', { name: '解散公會' });
      }
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
      detail.mockClear();
      await reconnect();
      await ready();
      if (view === '解散確認')
        expect(screen.getByRole('dialog', { name: '解散公會' })).toBeTruthy();
      else expect(screen.getByDisplayValue('未儲存的新名稱')).toBeTruthy();
      membership.joined_at = '2026-12-21T10:00:00Z';
      detail.mockClear();
      act(() => {
        FakeSocket.last.emit('system.resync');
      });
      await ready();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByLabelText<HTMLInputElement>('公會名稱').value).toBe(first.name);
      expect(write).not.toHaveBeenCalled();
    },
  );
  it('解散前身分讀取失敗，重試時若已換會員就關閉確認視窗，不執行解散', async () => {
    const { state } = serveMember();
    const remove = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(
      http.get(base + path, () =>
        HttpResponse.json({
          ...home,
          my_role: state.me.account.id === member.account.id ? 'LEADER' : null,
        }),
      ),
      http.delete(base + path, remove),
    );
    await openApp(path);
    fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
    fireEvent.click(await screen.findByRole('button', { name: '解散公會' }));
    server.use(http.get(base + '/me', () => HttpResponse.error(), { once: true }));
    fireEvent.click(button('解散公會'));
    const retry = await dialogRetry();
    expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
    state.me = {
      ...state.me,
      account: { ...state.me.account, id: '01a23ecd-c647-7234-ba54-08e800177652' },
    };
    fireEvent.click(retry);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await screen.findByRole('list', { name: '主要成員' });
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });
  it('切換頁面不顯示舊快取的會籍、本人或設定，等這一次讀取完成', async () => {
    serveMember();
    const { client } = await openApp('/guilds');
    await screen.findByRole('heading', { name: /已加入/ });
    client.setQueryData(['guild', 'detail', first.id, member.account.id], {
      ...home,
      my_role: 'LEADER',
    });
    const detail = pendingResponse();
    const firstList = pendingResponse();
    server.use(
      http.get(base + path, () => detail.promise),
      http.get(base + '/me/guilds', async () => (await firstList.promise).clone()),
    );
    fireEvent.click(cards().getByRole('button', { name: /楓之港/ }));
    await screen.findByRole('heading', { name: '公會首頁' });
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
    detail.resolve(HttpResponse.json({ ...home, my_role: 'OFFICER' }));
    await waitFor(() => {
      expect(client.getQueryData(['guild', 'detail', first.id, member.account.id])).toMatchObject({
        my_role: 'OFFICER',
      });
    });
    expect(screen.queryByRole('navigation', { name: '公會功能' })).toBeNull();
    firstList.resolve(page([mine]));
    fireEvent.click(await screen.findByRole('link', { name: '公會介紹' }));
    const officers = await screen.findByRole('list', { name: '主要成員' });
    const [self, other] = within(officers).getAllByRole('listitem');
    expect(self?.classList.contains('bg-selected')).toBe(true);
    expect(other?.classList.contains('bg-selected')).toBe(false);
    client.setQueryData(['guild', 'mine', member.account.id], [mine]);
    const guilds = pendingResponse();
    server.use(http.get(base + '/me/guilds', async () => (await guilds.promise).clone()));
    fireEvent.click(button('公會'));
    await screen.findByRole('heading', { name: '探索公會' });
    expect(screen.queryByRole('heading', { name: /已加入/ })).toBeNull();
    guilds.resolve(page([mine]));
    await screen.findByRole('heading', { name: /已加入/ });
  });
  it.each(['失敗', '分頁通知'])(
    '身分重讀%s後先補讀職務，停止訂閱期間已降職不能繼續解散',
    async (reason) => {
      serveMember();
      const remove = vi.fn(() => new HttpResponse(null, { status: 204 }));
      const membership: components['schemas']['GuildMyGuildItem'] = { ...mine, my_role: 'LEADER' };
      server.use(
        http.get(base + '/me/guilds', () => page([membership])),
        http.get(base + path, () => HttpResponse.json({ ...home, my_role: 'LEADER' })),
        http.delete(base + path, remove),
      );
      const { client } = await openApp(path);
      fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '尚未儲存' } });
      fireEvent.click(button('解散公會'));
      const detail = pendingResponse();
      membership.my_role = 'MEMBER';
      const reread = vi.fn(async () => (await detail.promise).clone());
      server.use(
        http.get(base + path, reread),
        http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
      );
      if (reason === '失敗')
        await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
      else
        act(() => {
          notifySessionChanged();
        });
      fireEvent.click(await dialogRetry());
      await waitFor(() => {
        expect(reread).toHaveBeenCalled();
      });
      expect(screen.queryByRole('button', { name: '解散公會' })?.matches(':enabled')).not.toBe(
        true,
      );
      detail.resolve(
        HttpResponse.json({
          ...home,
          my_role: membership.my_role,
          officers: home.officers.filter(({ account_id }) => account_id !== member.account.id),
        } satisfies components['schemas']['GuildDetailResponse']),
      );
      await screen.findByRole('heading', { name: '公會公告' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByDisplayValue('尚未儲存')).toBeNull();
      expect(screen.queryByRole('form', { name: '公會設定' })).toBeNull();
      expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
      expect(remove).not.toHaveBeenCalled();
    },
  );
  it('漏收換帳號通知，公會詳情不可把新帳號的職務存到舊帳號', async () => {
    const { state } = serveMember();
    const next = '01a23ecd-c647-7234-ba54-08e800177652';
    let changed = false;
    server.use(
      http.get(base + '/me/guilds', () =>
        page([{ ...mine, my_role: state.me.account.id === next ? 'LEADER' : 'MEMBER' }]),
      ),
      http.get(base + path, () => {
        if (changed) {
          state.me = { ...state.me, account: { ...state.me.account, id: next } };
          return HttpResponse.json({ ...home, my_role: 'LEADER' });
        }
        return HttpResponse.json({ ...home, my_role: 'MEMBER' });
      }),
    );
    const { client } = await openApp(path);
    const key = ['guild', 'detail', first.id, member.account.id];
    await waitFor(() => {
      expect(client.getQueryData(key)).toMatchObject({ my_role: 'MEMBER' });
    });
    changed = true;
    await act(() => client.invalidateQueries({ queryKey: key }));
    expect(client.getQueryData(key)).not.toMatchObject({ my_role: 'LEADER' });
    await screen.findByRole('link', { name: '公會設定' });
    expect(client.getQueryData(['identity', 'me'])).toMatchObject({ account: { id: next } });
  });

  it('身分重讀失敗會隱藏設定和草稿，恢復後可繼續編輯', async () => {
    serveMember();
    server.use(
      http.get(base + '/me/guilds', () => page([{ ...mine, my_role: 'LEADER' }])),
      http.get(base + path, () => HttpResponse.json({ ...home, my_role: 'LEADER' })),
    );
    const { client } = await openApp(path);
    fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
    fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '今晚集合' } });
    server.use(
      http.get(base + '/me', () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
    );
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
    await waitFor(() => {
      expect(screen.queryByDisplayValue('今晚集合')).toBeNull();
    });
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
    fireEvent.click(await dialogRetry());
    await screen.findByDisplayValue('今晚集合');
  });

  it.each(['儲存', '解散公會'])(
    '%s 遭拒後自動重讀，失敗可在視窗內重試，確認已降職就退出設定且不重送',
    async (action) => {
      serveMember();
      const refresh = pendingResponse();
      const write = action === '儲存' ? http.patch : http.delete;
      let writes = 0;
      let reread = false;
      server.use(
        http.get(base + '/me/guilds', () =>
          page([{ ...mine, my_role: writes ? 'OFFICER' : 'LEADER' }]),
        ),
        http.get(base + path, () => {
          if (!writes) return HttpResponse.json({ ...home, my_role: 'LEADER' });
          if (reread)
            return HttpResponse.json({
              ...home,
              my_role: 'OFFICER',
              officers: home.officers.map((officer) => ({ ...officer, role: 'OFFICER' })),
            });
          reread = true;
          return refresh.promise;
        }),
        write(base + path, () => {
          writes++;
          return problem(403, 'GUILD_FORBIDDEN');
        }),
      );
      await openApp(path);
      fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '新名字' } });
      if (action === '解散公會') fireEvent.click(button(action));
      fireEvent.click(button(action));
      await waitFor(() => {
        expect(reread).toBe(true);
        expect(screen.queryByRole('button', { name: action })).toBeNull();
        expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
        expect(screen.queryByDisplayValue('新名字')).toBeNull();
        expect(writes).toBe(1);
      });
      refresh.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
      const retry = await dialogRetry();
      expect(screen.queryByRole('button', { name: action })).toBeNull();
      fireEvent.click(retry);
      await screen.findByRole('heading', { name: '公會公告' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('button', { name: '儲存' })).toBeNull();
      expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
      expect(screen.queryByDisplayValue('新名字')).toBeNull();
      expect(writes).toBe(1);
    },
  );

  it.each(['儲存', '解散公會'])(
    '%s 回應中斷且詳情重讀失敗，在視窗內重試後用原鍵核對',
    async (action) => {
      serveMember();
      const write = action === '儲存' ? http.patch : http.delete;
      const keys: (string | null)[] = [];
      server.use(
        http.get(base + '/me/guilds', () => page([{ ...mine, my_role: 'LEADER' }])),
        http.get(base + path, () => HttpResponse.json({ ...home, my_role: 'LEADER' })),
        write(base + path, ({ request }) => {
          keys.push(request.headers.get('Idempotency-Key'));
          if (keys.length > 1)
            return action === '儲存'
              ? HttpResponse.json(home)
              : new HttpResponse(null, { status: 204 });
          server.use(
            http.get(base + path, () => problem(400, 'REQUEST_VALIDATION_FAILED'), { once: true }),
          );
          return HttpResponse.error();
        }),
      );
      await openApp(path);
      fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      fireEvent.change(await screen.findByLabelText('公會名稱'), { target: { value: '新名字' } });
      if (action === '解散公會') fireEvent.click(button(action));
      fireEvent.click(button(action));
      fireEvent.click(await dialogRetry());
      fireEvent.click(await enabledVerification());
      await waitFor(() => {
        expect(keys).toHaveLength(2);
      });
      expect(keys[0]).toBeTruthy();
      expect(keys[1]).toBe(keys[0]);
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
    },
  );
  it('從主導覽回到已加入與探索公會，首頁不重複提供所有公會按鈕', async () => {
    serveMember();
    server.use(http.get(base + path, () => HttpResponse.json({ ...home, my_role: 'LEADER' })));
    const { router } = await openApp(path);
    await screen.findByRole('link', { name: '公會設定' });
    expect(screen.queryByRole('button', { name: '所有公會' })).toBeNull();
    fireEvent.click(button('公會'));
    await screen.findByRole('heading', { name: /已加入/ });
    await screen.findByRole('heading', { name: '探索公會' });
    expect(router.state.location.pathname).toBe('/guilds');
    expect(await cards().findByRole('button', { name: /楓之港/ })).toBeTruthy();
    expect(await cards().findByRole('button', { name: /藍色小鎮/ })).toBeTruthy();
  });
  it('會長排在幹部前，有代碼才顯示，未加入者沒有設定及入會操作', async () => {
    await openApp(path);
    const list = await screen.findByRole('list', { name: '主要成員' });
    const [leader, officer] = within(list).getAllByRole('listitem');
    expect(leader?.textContent).toMatch(/小星星.*#AB123456.*會長/);
    expect(officer?.textContent).toMatch(/月亮.*幹部/);
    expect(officer?.textContent).not.toContain('#');
    expect(screen.getByText('<b>早安</b>')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
    expect(screen.queryByRole('button', { name: '加入公會' })).toBeNull();
  });
  it.each(['OFFICER', null] as const)(
    '設定中職務變成 %s 時清除草稿並返回可用首頁',
    async (role) => {
      serveMember();
      let leader = true;
      const write = vi.fn(() => HttpResponse.error());
      server.use(
        http.get(base + path, () =>
          HttpResponse.json({ ...home, my_role: leader ? 'LEADER' : role }),
        ),
        http.patch(base + path, write),
        http.delete(base + path, write),
      );
      const { client, router } = await openApp(path);
      fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      await screen.findByRole('form', { name: '公會設定' });
      fireEvent.change(screen.getByLabelText('公會名稱'), { target: { value: '私密草稿' } });
      if (!role) {
        fireEvent.click(button('解散公會'));
        await screen.findByRole('dialog', { name: '解散公會' });
      }
      leader = false;
      await act(() => client.invalidateQueries({ queryKey: ['guild'] }));
      await screen.findByRole('heading', { name: role ? '公會公告' : '公會介紹' });
      expect(router.state.location.search).toEqual({});
      expect(screen.queryByRole('form', { name: '公會設定' })).toBeNull();
      expect(screen.queryByRole('link', { name: '公會設定' })).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('button', { name: '儲存' })).toBeNull();
      expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
      expect(screen.queryByDisplayValue('私密草稿')).toBeNull();
      if (!role) expect(button('直接加入')).toBeTruthy();
      leader = true;
      await act(() => client.invalidateQueries({ queryKey: ['guild', 'detail'] }));
      fireEvent.click(await screen.findByRole('link', { name: '公會設定' }));
      await screen.findByDisplayValue('楓之港');
      expect(screen.queryByDisplayValue('私密草稿')).toBeNull();
      expect(write).not.toHaveBeenCalled();
    },
  );
  it('查無公會時返回列表並提示', async () => {
    server.use(http.get(base + path, () => problem(404, 'GUILD_NOT_FOUND')));
    const { router } = await openApp(path);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/guilds');
    });
    expect(await screen.findByText('這個公會已解散或不存在。')).toBeTruthy();
  });
});
