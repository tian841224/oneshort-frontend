import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient, onSessionEvent } from '../../../shared/api';
import { useMe } from '../../identity';
import {
  base,
  limited,
  member,
  pendingResponse,
  problem,
  serveMember,
} from '../../identity/fixtures';
import type { GuildDetail, GuildMember, GuildRole, PendingRequest } from '../api';
import { GuildMembers } from './guild-members';

const guild: GuildDetail = {
  id: '69a97636-a779-49b4-b528-12c96f411111',
  name: '弓箭手村',
  description_html: null,
  icon_version: null,
  member_count: 3,
  capacity: null,
  min_level: 1,
  my_role: 'LEADER',
  officers: [],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  created_by: null,
  join_mode: 'APPROVAL',
};
const moon: GuildMember = {
  account_id: '69a97636-a779-49b4-b528-12c96f422222',
  display_name: '月光',
  player_code: 'MOON88',
  role: 'MEMBER',
  joined_at: '2026-12-31T16:05:00Z',
};
const officer: GuildMember = {
  ...moon,
  account_id: '69a97636-a779-49b4-b528-12c96f433333',
  display_name: '雪花',
  player_code: null,
  role: 'OFFICER',
};
const applicant: PendingRequest = {
  id: '69a97636-a779-49b4-b528-12c96f444444',
  account_id: '69a97636-a779-49b4-b528-12c96f455555',
  display_name: '晨星',
  player_code: 'STAR88',
  created_at: '2026-12-31T16:10:00Z',
};

const url = base + '/guilds/' + guild.id;
const members = url + '/members';
const requests = url + '/join-requests';
const review = requests + '/' + applicant.id;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const complete = () => new HttpResponse(null, { status: 204 });
function page(items: GuildMember[] | PendingRequest[], next_cursor: string | null = null) {
  return HttpResponse.json({ items, next_cursor });
}
function row(name: string) {
  const li = screen.getByText(name).closest('li');
  if (!li) throw new Error('找不到成員列');
  return within(li);
}
async function click(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  serveMember();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function open(role: GuildRole = 'LEADER', officers: GuildMember[] = []) {
  const client = createQueryClient();
  const onLeft = vi.fn();
  const self: GuildMember = {
    ...moon,
    account_id: member.account.id,
    display_name: '小晴',
    player_code: null,
    role,
  };
  const state = {
    roster: [self, officer, moon],
    queue: [applicant],
  };
  const detail = { ...guild, my_role: role, officers };
  const readRequests = vi.fn(() => page(state.queue));
  server.use(
    http.get(members, () => page(state.roster)),
    http.get(requests, readRequests),
  );
  function Page({ disabled, suspended }: { disabled: boolean; suspended: boolean }) {
    const me = useMe();
    useQuery({
      queryKey: ['guild', 'mine', member.account.id],
      queryFn: () => [{ ...detail, joined_at: self.joined_at }],
    });
    useQuery({
      queryKey: ['guild', 'detail', guild.id, member.account.id],
      queryFn: () => detail,
    });
    return (
      me.data && (
        <GuildMembers
          guild={detail}
          accountId={member.account.id}
          onLeft={onLeft}
          disabled={disabled}
          suspended={suspended}
        />
      )
    );
  }
  const frame = (disabled: boolean, suspended = false) => (
    <QueryClientProvider client={client}>
      <main>
        <Page disabled={disabled} suspended={suspended} />
      </main>
    </QueryClientProvider>
  );
  const view = render(frame(false));
  return {
    client,
    state,
    readRequests,
    onLeft,
    refresh: (disabled: boolean, suspended = false) => {
      view.rerender(frame(disabled, suspended));
    },
  };
}

it.each(['接受', '升為幹部'])(
  '%s結果不明，恢復後未讀到目標時先重試失敗的分頁，核對沿用原鍵',
  async (operation) => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const { refresh, client } = open();
    const accept = operation === '接受';
    const keys: (string | null)[] = [];
    const more = vi.fn<() => Response>(() => (accept ? page([applicant]) : page([moon])));
    more.mockImplementationOnce(() => (accept ? limited() : problem(400, 'GUILD_INVALID')));
    server.use(
      http.patch(accept ? review : members + '/' + moon.account_id, ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return keys.length === 1 ? HttpResponse.error() : complete();
      }),
    );
    await click(operation);
    await screen.findByRole('button', { name: '核對結果' });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    refresh(true, true);
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(0));
    server.use(
      http.get(accept ? requests : members, ({ request }) =>
        new URL(request.url).searchParams.has('cursor') ? more() : page([], 'next'),
      ),
    );
    refresh(false);
    if (accept) {
      await screen.findByRole('button', { name: /秒後可重試/ });
      expect(button(/秒後可重試/).disabled).toBe(true);
      await act(() => vi.advanceTimersByTimeAsync(31000));
    }
    await screen.findByRole('button', { name: '重試' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('離開公會').disabled).toBe(true);
    expect(more).toHaveBeenCalledOnce();
    expect(keys).toHaveLength(1);
    await click('重試');
    await click('核對結果');
    await waitFor(() => {
      expect(keys).toHaveLength(2);
    });
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  },
);

it.each(['已退出', '重新加入'])(
  '移除對象移到下一頁，確認%s後關閉視窗且不再送出',
  async (status) => {
    const { client } = open();
    const more = pendingResponse();
    const nextPage = vi.fn(() => more.promise);
    const remove = vi.fn(complete);
    await screen.findByText('月光');
    fireEvent.click(row('月光').getByRole('button', { name: '移除' }));
    server.use(
      http.delete(members + '/' + moon.account_id, remove),
      http.get(members, ({ request }) =>
        new URL(request.url).searchParams.has('cursor') ? nextPage() : page([officer], 'next'),
      ),
    );
    await act(() => client.invalidateQueries({ queryKey: ['guild', 'members'] }));
    await waitFor(() => {
      expect(nextPage).toHaveBeenCalledOnce();
    });
    expect(button('離開公會').disabled).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    more.resolve(page(status === '已退出' ? [] : [{ ...moon, joined_at: '2027-01-01T00:00:00Z' }]));
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(button('離開公會').disabled).toBe(false);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  },
);

it('離會確認視窗開著時重新讀取公會，核對職務期間停用送出', async () => {
  const { refresh } = open('MEMBER');
  const leave = vi.fn(complete);
  server.use(http.delete(members + '/me', leave));
  await screen.findByText('月光');
  await click('離開公會');
  refresh(true);
  expect(button('確認離開').disabled).toBe(true);
  fireEvent.click(button('確認離開'));
  expect(leave).not.toHaveBeenCalled();
  refresh(false);
  await click('確認離開');
  await waitFor(() => {
    expect(leave).toHaveBeenCalledOnce();
  });
});

it.each([
  [401, 'ACCESS_SESSION_REQUIRED', 'expired'],
  [403, 'ACCESS_MEMBER_REQUIRED', 'member-required'],
] as const)('離會收到 %s 時關閉確認視窗，交由登入流程提示', async (status, code, event) => {
  const { onLeft } = open('MEMBER');
  const events: string[] = [];
  const off = onSessionEvent((reason) => events.push(reason));
  try {
    server.use(http.delete(members + '/me', () => problem(status, code)));
    await screen.findByText('月光');
    await click('離開公會');
    await click('確認離開');
    await waitFor(() => {
      expect(events).toEqual([event]);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onLeft).not.toHaveBeenCalled();
  } finally {
    off();
  }
});

it('成員只讀名單，加入時間含臺灣日期與年份，無審核或管理操作', async () => {
  const { readRequests } = open('MEMBER');
  await screen.findByText('月光');
  expect(row('月光').getByText('#MOON88')).toBeTruthy();
  expect(row('月光').getByText('成員')).toBeTruthy();
  expect(row('月光').getByText('加入時間 2027-01-01 00:05')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: '入會審核' })).toBeNull();
  expect(readRequests).not.toHaveBeenCalled();
  expect(screen.getAllByRole('button')).toEqual([button('離開公會')]);
});

it('幹部可審核、移除一般成員，無法更動自己、會長或其他幹部', async () => {
  const { state } = open('OFFICER');
  state.roster.push({
    ...officer,
    account_id: '69a97636-a779-49b4-b528-12c96f466666',
    display_name: '隊長星',
    role: 'LEADER',
  });
  await screen.findByText('晨星');
  await screen.findByText('月光');
  for (const name of ['小晴', '雪花', '隊長星']) expect(row(name).queryByRole('button')).toBeNull();
  expect(row('月光').getAllByRole('button')).toEqual([button('移除')]);
  expect(row('晨星').getAllByRole('button')).toEqual([button('接受'), button('婉拒')]);
});

it('會長確認移除前若目標職務改變，關閉舊確認，不送出請求', async () => {
  const { state, client } = open();
  const remove = vi.fn(complete);
  server.use(http.delete(members + '/' + moon.account_id, remove));
  await screen.findByText('月光');
  fireEvent.click(row('月光').getByRole('button', { name: '移除' }));
  expect(button('確認移除')).toBeTruthy();
  state.roster = [{ ...moon, role: 'OFFICER' }];
  await act(() => client.invalidateQueries({ queryKey: ['guild'] }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(row('月光').getByText('幹部')).toBeTruthy();
  expect(remove).not.toHaveBeenCalled();
});

it('接受中連點只送出一次，成功後更新待審與成員名單', async () => {
  const { state } = open();
  const delayed = pendingResponse();
  const bodies: unknown[] = [];
  server.use(
    http.patch(review, async ({ request }) => {
      bodies.push(await request.json());
      return delayed.promise;
    }),
  );
  await screen.findByText('晨星');
  const accept = button('接受');
  fireEvent.click(accept);
  fireEvent.click(accept);
  await waitFor(() => {
    expect(bodies).toEqual([{ action: 'accept' }]);
  });
  expect(button('處理中…').disabled).toBe(true);
  expect(button('離開公會').disabled).toBe(true);
  state.queue = [];
  state.roster.push({
    ...moon,
    account_id: applicant.account_id,
    display_name: '晨星',
    player_code: 'STAR88',
  });
  delayed.resolve(complete());
  await screen.findByText('目前沒有待審的入會申請。');
  await within(screen.getByRole('list', { name: '成員名單' })).findByText('晨星');
  expect(bodies).toHaveLength(1);
});

it('接受申請時公會已額滿，通知管理者並保留原申請，成員名單不增加', async () => {
  const { readRequests, client } = open();
  const accept = vi.fn(() => problem(409, 'GUILD_FULL'));
  server.use(http.patch(review, accept));
  await screen.findByText('晨星');
  await click('接受');
  await screen.findByText('公會已額滿。');
  expect(accept).toHaveBeenCalledOnce();
  await waitFor(() => {
    expect(readRequests).toHaveBeenCalledTimes(2);
    expect(client.isFetching()).toBe(0);
  });
  await click('取消');
  expect(within(screen.getByRole('list', { name: '入會審核' })).getByText('晨星')).toBeTruthy();
  expect(within(screen.getByRole('list', { name: '成員名單' })).queryByText('晨星')).toBeNull();
  expect(button('接受').disabled).toBe(false);
});

it('編輯婉拒原因途中重讀會籍，核對期間鎖定輸入，恢復時保留草稿', async () => {
  const { refresh } = open();
  await screen.findByText('晨星');
  await click('婉拒');
  const field = screen.getByLabelText<HTMLTextAreaElement>('婉拒原因（選填）');
  fireEvent.change(field, { target: { value: '名額已滿' } });
  refresh(true);
  expect(button('確認婉拒').disabled).toBe(true);
  expect(field.disabled).toBe(true);
  refresh(false);
  expect(field.disabled).toBe(false);
  expect(field.value).toBe('名額已滿');
});

it('婉拒原因最多 500 字，結果不明時保留原文，核對沿用原鍵', async () => {
  const { state } = open();
  const keys: (string | null)[] = [];
  const bodies: unknown[] = [];
  server.use(
    http.patch(review, async ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      bodies.push(await request.json());
      if (keys.length === 1) return problem(503, 'SYSTEM_INTERNAL_ERROR');
      state.queue = [];
      return complete();
    }),
  );
  await screen.findByText('晨星');
  await click('婉拒');
  const reason = '  ' + '🍁'.repeat(497) + ' ';
  const field = screen.getByLabelText<HTMLTextAreaElement>('婉拒原因（選填）');
  fireEvent.change(field, { target: { value: reason + '字' } });
  await screen.findByText('婉拒原因最多 500 字。');
  expect(button('確認婉拒').disabled).toBe(true);
  fireEvent.change(field, { target: { value: reason } });
  await click('確認婉拒');
  await screen.findByText('尚未收到結果，請核對這次操作是否成功。');
  expect(field.value).toBe(reason);
  expect(field.disabled).toBe(true);
  await click('核對結果');
  await screen.findByText('目前沒有待審的入會申請。');
  expect(keys[0]).toBeTruthy();
  expect(keys).toEqual([keys[0], keys[0]]);
  expect(bodies).toEqual([
    { action: 'reject', reason },
    { action: 'reject', reason },
  ]);
});

it('會長離會要再次確認並提醒接任與解散，取消不送出，成功才離頁', async () => {
  const { onLeft } = open();
  const leave = vi.fn(complete);
  server.use(http.delete(members + '/me', leave));
  await screen.findByText('月光');
  await click('離開公會');
  expect(screen.getByText(/自動接任.*解散/)).toBeTruthy();
  await click('取消');
  expect(leave).not.toHaveBeenCalled();
  await click('離開公會');
  await click('確認離開');
  await waitFor(() => {
    expect(onLeft).toHaveBeenCalledOnce();
  });
  expect(leave).toHaveBeenCalledOnce();
});

it('載入、讀取失敗、重試與空名單都有回饋', async () => {
  const delayed = pendingResponse();
  const { state } = open('MEMBER');
  state.roster = [];
  server.use(http.get(members, () => delayed.promise, { once: true }));
  await screen.findByText('正在讀取公會…');
  delayed.resolve(problem(400, 'REQUEST_VALIDATION_FAILED'));
  await screen.findByRole('alert');
  await click('重試');
  await screen.findByText('目前沒有成員。');
});

it('首批名單先顯示會長與幹部，翻頁後仍各列一次，一般成員維持原順序', async () => {
  const leader = {
    ...moon,
    account_id: member.account.id,
    display_name: '小晴',
    role: 'LEADER',
  } satisfies GuildMember;
  const deputy = { ...officer, account_id: 'deputy', display_name: '秋風' };
  const other = { ...moon, account_id: 'other', display_name: '小星' };
  const last = { ...moon, account_id: 'last', display_name: '白雲' };
  const later = pendingResponse();
  open('LEADER', [officer, leader, deputy]);
  server.use(
    http.get(members, ({ request }) =>
      new URL(request.url).searchParams.has('cursor')
        ? later.promise
        : page([moon, other, officer], 'more'),
    ),
  );
  const names = () =>
    within(screen.getByRole('list', { name: '成員名單' }))
      .getAllByRole('listitem')
      .map((item) => item.querySelector('bdi')?.textContent);
  await screen.findByText('小星');
  expect(names()).toEqual(['小晴', '雪花', '秋風', '月光', '小星']);
  later.resolve(page([last, deputy, leader]));
  await screen.findByText('白雲');
  expect(names()).toEqual(['小晴', '雪花', '秋風', '月光', '小星', '白雲']);
});

it('名單與待審清單各用自己的游標，依回傳順序顯示且不重複列出', async () => {
  open();
  const later = {
    ...applicant,
    id: '69a97636-a779-49b4-b528-12c96f477777',
    account_id: '69a97636-a779-49b4-b528-12c96f488888',
    display_name: '晚星',
    created_at: '2026-12-31T15:10:00Z',
  };
  server.use(
    http.get(members, ({ request }) =>
      new URL(request.url).searchParams.get('cursor') === 'members+2'
        ? page([officer, moon])
        : page([officer], 'members+2'),
    ),
    http.get(requests, ({ request }) =>
      new URL(request.url).searchParams.get('cursor') === 'requests+2'
        ? page([applicant, later])
        : page([applicant], 'requests+2'),
    ),
  );
  await screen.findByText('晚星');
  await screen.findByText('月光');
  const pending = within(screen.getByRole('list', { name: '入會審核' }));
  expect(
    pending.getAllByRole('listitem').map((item) => item.querySelector('bdi')?.textContent),
  ).toEqual(['晨星', '晚星']);
  expect(screen.getAllByText('雪花')).toHaveLength(1);
});

it('會長能升降其他成員、確認轉讓，不可管理自己', async () => {
  const { state } = open();
  const changes: unknown[] = [];
  server.use(
    http.patch(members + '/' + moon.account_id, async ({ request }) => {
      changes.push(await request.json());
      state.roster = [{ ...moon, role: changes.length === 1 ? 'OFFICER' : 'MEMBER' }];
      return complete();
    }),
    http.post(url + '/leadership-transfers', async ({ request }) => {
      changes.push(await request.json());
      return complete();
    }),
  );
  await screen.findByText('月光');
  expect(row('小晴').queryByRole('button')).toBeNull();
  await click('升為幹部');
  await click('降為成員');
  await screen.findByRole('button', { name: '升為幹部' });
  await click('轉讓會長');
  expect(changes).toEqual([{ role: 'OFFICER' }, { role: 'MEMBER' }]);
  await click('確認轉讓');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(changes).toEqual([
    { role: 'OFFICER' },
    { role: 'MEMBER' },
    { account_id: moon.account_id },
  ]);
});

it('幹部移除成員前必須確認，離線時停用，恢復連線後成功移除', async () => {
  const { state } = open('OFFICER');
  const kick = vi.fn(() => {
    state.roster = [officer];
    return complete();
  });
  server.use(http.delete(members + '/' + moon.account_id, kick));
  await screen.findByText('月光');
  await click('移除');
  expect(kick).not.toHaveBeenCalled();
  const network = vi.spyOn(navigator, 'onLine', 'get');
  network.mockReturnValue(false);
  fireEvent(window, new Event('offline'));
  expect(button('確認移除').disabled).toBe(true);
  const delayed = pendingResponse();
  const reload = vi.fn(() => delayed.promise);
  server.use(http.get(members, reload, { once: true }));
  network.mockReturnValue(true);
  fireEvent(window, new Event('online'));
  await waitFor(() => {
    expect(reload).toHaveBeenCalledOnce();
    expect(button('確認移除').disabled).toBe(true);
  });
  delayed.resolve(page(state.roster));
  await click('確認移除');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  await waitFor(() => {
    expect(screen.queryByText('月光')).toBeNull();
  });
  expect(kick).toHaveBeenCalledOnce();
});

it('限流倒數期間不能重送或改用其他操作，倒數後沿用同一把鍵', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const { state } = open();
  const keys: (string | null)[] = [];
  server.use(
    http.patch(review, ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      if (keys.length === 1) {
        const response = problem(429, 'REQUEST_RATE_LIMITED');
        response.headers.set('Retry-After', '60');
        return response;
      }
      state.queue = [];
      return complete();
    }),
  );
  await screen.findByText('晨星');
  await click('婉拒');
  await click('確認婉拒');
  await screen.findByRole('button', { name: /秒後可重試/ });
  expect(button(/秒後可重試/).disabled).toBe(true);
  expect(button('離開公會').disabled).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(61000));
  await click('確認婉拒');
  await screen.findByText('目前沒有待審的入會申請。');
  expect(keys[0]).toBeTruthy();
  expect(keys).toEqual([keys[0], keys[0]]);
});

it('接受時申請已失效，重讀後移除該列，仍告知結果且無法重送', async () => {
  const { state } = open();
  server.use(
    http.patch(review, () => {
      state.queue = [];
      return problem(404, 'GUILD_JOIN_REQUEST_NOT_FOUND');
    }),
  );
  await screen.findByText('晨星');
  await click('接受');
  await screen.findByText('目前沒有待審的入會申請。');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('alert').textContent).toBe('這筆申請已處理或不存在。');
  expect(screen.queryByText('晨星')).toBeNull();
});

it('審核失敗後保留原因，後端欄位錯誤需先修改再送出', async () => {
  const { state } = open();
  const bodies: unknown[] = [];
  server.use(
    http.patch(review, async ({ request }) => {
      bodies.push(await request.json());
      if (bodies.length === 1) return problem(400, 'REQUEST_VALIDATION_FAILED', 'reason');
      state.queue = [];
      return complete();
    }),
  );
  await screen.findByText('晨星');
  await click('婉拒');
  const field = screen.getByLabelText<HTMLTextAreaElement>('婉拒原因（選填）');
  fireEvent.change(field, { target: { value: '週末出團' } });
  await click('確認婉拒');
  await waitFor(() => {
    expect(field.getAttribute('aria-invalid')).toBe('true');
  });
  expect(button('確認婉拒').disabled).toBe(true);
  expect(field.value).toBe('週末出團');
  fireEvent.change(field, { target: { value: '' } });
  await click('確認婉拒');
  await screen.findByText('目前沒有待審的入會申請。');
  expect(bodies).toEqual([{ action: 'reject', reason: '週末出團' }, { action: 'reject' }]);
});
