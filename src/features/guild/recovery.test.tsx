import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { base, guest, member, pendingResponse, problem, serveMember } from '../identity/fixtures';
import { button, openApp } from '../../mocks/app';
import { FakeSocket } from '../../mocks/fake-socket';

const id = '01a23ecd-d6b0-7a12-8256-2496582960b1';
const path = '/guilds/' + id;
const guild = {
  id,
  name: '晨曦',
  join_mode: 'APPROVAL',
  my_role: 'LEADER',
  officers: [],
  description_html: null,
  member_count: 2,
  icon_version: null,
};

afterEach(() => {
  vi.restoreAllMocks();
});

async function click(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

it.each(['入會', '婉拒', '第二頁婉拒'])(
  '%s結果不明且詳情重讀失敗，身分及目標確認後沿用原內容與鍵',
  async (operation) => {
    const join = operation === '入會';
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const viewport = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
    const second = operation === '第二頁婉拒';
    const target = {
      id: 'request',
      account_id: 'applicant',
      display_name: '初雪',
      player_code: null,
      created_at: '2026-12-29T10:00:00Z',
    };
    const next = pendingResponse();
    const resume = vi.fn(() => next.promise);
    const extra = vi.fn(() => HttpResponse.json({ items: [], next_cursor: null }));
    const requests = base + path + '/join-requests';
    const sent: { body: unknown; key: string | null }[] = [];
    let failed = false;
    async function submit({ request }: { request: Request }) {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      if (sent.length === 1) {
        failed = true;
        return HttpResponse.error();
      }
      return join
        ? HttpResponse.json({ status: 'JOINED' })
        : new HttpResponse(null, { status: 204 });
    }
    server.use(
      http.get(base + '/me', () => HttpResponse.json({ ...member, character: guest.character })),
      http.get(base + '/me/characters', () =>
        HttpResponse.json({ items: [guest.character], next_cursor: null }),
      ),
      http.get(base + path, () =>
        failed
          ? problem(400, 'GUILD_INVALID')
          : HttpResponse.json({
              ...guild,
              join_mode: join ? 'PASSWORD' : 'APPROVAL',
              my_role: join ? null : 'LEADER',
            }),
      ),
      http.get(base + path + '/members', () => HttpResponse.json({ items: [], next_cursor: null })),
      http.get(requests, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === 'unused') return extra();
        if (second && !cursor)
          return HttpResponse.json({
            items: [{ ...target, id: 'first', account_id: 'first', display_name: '秋風' }],
            next_cursor: 'next',
          });
        if (second && sent.length && !failed) return resume();
        return HttpResponse.json({ items: [target], next_cursor: null });
      }),
      http.post(requests, submit),
      http.patch(requests + '/request', submit),
    );
    await openApp(join ? path : path + '/members');
    await screen.findByText('晨曦');
    if (join) await click('輸入密碼');
    else {
      const row = (await screen.findByText('初雪')).closest('li');
      if (!row) throw new Error('找不到申請列');
      fireEvent.click(within(row).getByRole('button', { name: '婉拒' }));
    }
    const field = join ? '公會密碼' : '婉拒原因（選填）';
    const value = join ? 'winter' : '名額不足';
    fireEvent.change(screen.getByLabelText(field), { target: { value } });
    await click(join ? '加入公會' : '確認婉拒');
    await screen.findByText('無法取得公會。');
    expect(screen.queryByLabelText(field)).toBeNull();
    expect(screen.queryByText('初雪')).toBeNull();
    // 排除清單捲到底部時的自動載入，只靠表單復原找回先前的目標。
    if (second) viewport.mockReturnValue(0);
    failed = false;
    await click('重試');
    if (second) {
      await waitFor(() => {
        expect(resume).toHaveBeenCalledOnce();
      });
      expect(screen.queryByLabelText(field)).toBeNull();
      expect(sent).toHaveLength(1);
      next.resolve(HttpResponse.json({ items: [target], next_cursor: 'unused' }));
    }
    await screen.findByRole('button', { name: '核對結果' });
    expect(screen.getByLabelText<HTMLInputElement>(field).value).toBe(value);
    expect(extra).not.toHaveBeenCalled();
    await click('核對結果');
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[0]?.key).toBeTruthy();
    expect(sent[0]?.body).toEqual(join ? { password: value } : { action: 'reject', reason: value });
    expect(sent[1]).toEqual(sent[0]);
  },
);

const roster = path + '/members';

async function startLeave(role: 'LEADER' | 'MEMBER') {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const { state } = serveMember();
  const reply = pendingResponse();
  const leave = vi.fn(() => reply.promise);
  const empty = () => HttpResponse.json({ items: [], next_cursor: null });
  server.use(
    http.get(base + '/guilds', empty),
    http.get(base + '/me/guilds', empty),
    http.get(base + path, () => HttpResponse.json({ ...guild, my_role: role })),
    http.get(base + roster, empty),
    http.get(base + path + '/join-requests', empty),
    http.delete(base + roster + '/me', leave),
  );
  const { client, router } = await openApp(roster);
  await screen.findByText('目前沒有成員。');
  const socket = FakeSocket.last;
  act(() => {
    socket.accept();
  });
  await click('離開公會');
  await click('確認離開');
  await waitFor(() => {
    expect(leave).toHaveBeenCalledOnce();
    expect(client.isMutating()).toBe(1);
  });
  return { state, reply, client, router, socket };
}

it.each([
  ['guild.member_left', '已離會', '成功'],
  ['subscription.revoked', '已離會', '成功'],
  ['subscription.revoked', '已解散', '成功'],
  ['guild.disbanded', '已解散', '成功'],
  ['guild.member_left', '已離會', '失敗'],
  ['subscription.revoked', '已離會', '結果不明'],
  ['guild.disbanded', '已解散', '結果不明'],
] as const)(
  '主動離會先收到 %s，確認%s後立即收起資料，離會%s再決定導向',
  async (event, status, outcome) => {
    const { reply, client, router, socket } = await startLeave('LEADER');
    const room = 'guild:' + id;
    const gone = status === '已解散';
    const detail = vi.fn(() =>
      gone ? problem(404, 'GUILD_NOT_FOUND') : HttpResponse.json({ ...guild, my_role: null }),
    );
    server.use(http.get(base + path, detail));
    const success = outcome === '成功';
    try {
      expect(socket.rooms('subscribe')).toContain(room);
      expect(socket.rooms('subscribe')).toContain(room + ':officers');
      act(() => {
        if (event === 'subscription.revoked')
          socket.emit(event, { rooms: [room] }, 'account:' + member.account.id);
        else if (event === 'guild.disbanded') socket.emit(event, { guild_id: id }, room);
        else socket.emit(event, { guild_id: id, account_id: member.account.id }, room);
      });
      await waitFor(() => {
        if (event !== 'guild.disbanded') expect(detail).toHaveBeenCalled();
        expect(client.isFetching()).toBe(0);
        expect(socket.rooms('unsubscribe')).toContain(room + ':officers');
        if (event !== 'subscription.revoked') expect(socket.rooms('unsubscribe')).toContain(room);
        expect(screen.queryByRole('heading', { name: '入會審核' })).toBeNull();
        expect(screen.queryByRole('heading', { name: '成員名單' })).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(router.state.location.pathname).toBe(roster);
      expect(screen.getByText('處理中…')).toBeTruthy();
    } finally {
      reply.resolve(
        success
          ? new HttpResponse(null, { status: 204 })
          : outcome === '失敗'
            ? problem(404, 'GUILD_MEMBER_NOT_FOUND')
            : HttpResponse.error(),
      );
    }
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(router.state.location.pathname).toBe(success || gone ? '/guilds' : path);
    });
    if (success || gone) {
      await screen.findByRole('heading', { name: '公會' });
      expect(!!screen.queryByText('這個公會已解散或不存在。')).toBe(!success);
    } else await screen.findByRole('heading', { name: '公會首頁' });
  },
);

it('離會結果不明且仍在公會時可以核對，之後被移除立即回到公開首頁', async () => {
  const { reply, router, socket } = await startLeave('MEMBER');
  reply.resolve(HttpResponse.error());
  await waitFor(() => {
    expect(button('核對結果').disabled).toBe(false);
  });
  expect(router.state.location.pathname).toBe(roster);
  server.use(http.get(base + path, () => HttpResponse.json({ ...guild, my_role: null })));
  act(() => {
    socket.emit(
      'guild.member_left',
      { guild_id: id, account_id: member.account.id },
      'guild:' + id,
    );
  });
  await screen.findByRole('heading', { name: '公會首頁' });
  expect(router.state.location.pathname).toBe(path);
});

it.each(['留在原頁', '前往公會首頁', '換成另一位會員'])(
  '等待離會回應時%s，只有原會員仍在原頁才前往公會列表',
  async (stage) => {
    const { state, reply, client, router } = await startLeave('MEMBER');
    let expected = '/guilds';
    if (stage === '前往公會首頁') {
      expected = path;
      await act(() => router.navigate({ to: '/guilds/$guildId', params: { guildId: id } }));
      await screen.findByRole('heading', { name: '公會首頁' });
    } else if (stage === '換成另一位會員') {
      expected = roster;
      state.me = {
        ...state.me,
        account: { ...state.me.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b5' },
      };
      await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(button('離開公會').disabled).toBe(false);
      });
    }
    reply.resolve(new HttpResponse(null, { status: 204 }));
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
      expect(client.isFetching()).toBe(0);
      expect(router.state.location.pathname).toBe(expected);
    });
  },
);
