import { onlineManager, QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type ErrorCode, readCurrent, readCurrentItems } from '../../shared/api';
import { pendingResponse } from '../identity/fixtures';
import {
  clearPreviousAccount,
  loseGuildRole,
  loseRooms,
  partyKeys,
  regainGuildRole,
  revokeGuildParties,
  roomsOf,
  watchPartyEntry,
} from './access';
import { party, room } from './fixtures';
import { callRoom } from './room-calls';

const account = 'account';
const first = room(1, '甲會', { scope: 'GUILD', guild_id: 'a' });
const second = room(2, '乙會', { scope: 'GUILD', guild_id: 'b' });
const open = room(3, '公開房');
const rooms = [first, second, open];
const detail = (id: string) => [...partyKeys.detail(id), account];
const mine = [...partyKeys.myRooms(), account];
const lost = (id: string) => id === 'a';
const nobody = {
  is_member: false,
  is_manager: false,
  is_visitor: false,
  has_pending_application: false,
};
const seen = (item: typeof first, viewer: Partial<typeof nobody> = {}) => ({
  ...item,
  viewer: { ...nobody, ...viewer },
});
const managed = (item: typeof first, viewer = {}) => seen(item, { is_manager: true, ...viewer });

/** 收到單房撤銷或訂閱被拒。 */
function revoke(client: QueryClient, ...ids: string[]) {
  return loseRooms(
    client,
    account,
    'subscription',
    roomsOf((id) => ids.includes(id)),
  );
}
function revokeChat(client: QueryClient, ...ids: string[]) {
  return loseRooms(
    client,
    account,
    'chat',
    roomsOf((id) => ids.includes(id)),
  );
}
/** 詳情的讀取遭拒。 */
async function refuse(client: QueryClient, id: string, status: number, code?: ErrorCode) {
  const error = new ApiError({
    status,
    code: code ?? (status === 403 ? 'ACCESS_FORBIDDEN' : 'PARTY_NOT_FOUND'),
  });
  await expect(
    callRoom(client, account, 'partyGetParty', [id, new AbortController().signal], {
      queryKey: detail(id),
      through: () => Promise.reject(error),
    }),
  ).rejects.toBe(error);
}

/** 依序回覆 replies 的讀取，每一筆都等 gate。之後沿用最後一筆。 */
function serve(client: QueryClient, queryKey: readonly unknown[], ...replies: unknown[]) {
  const gate = pendingResponse();
  const read = vi.fn(async () => {
    const index = Math.min(read.mock.calls.length, replies.length) - 1;
    await gate.promise;
    const reply = replies[index];
    if (reply instanceof Error) throw reply;
    return reply;
  });
  const load = Array.isArray(replies[0])
    ? () => readCurrentItems(client, queryKey, read as () => Promise<unknown[]>)
    : () => readCurrent<unknown>(client, queryKey, read);
  const result = client.query<unknown>({ queryKey, queryFn: load });
  result.catch(() => undefined);
  return {
    read,
    result,
    resolve: () => {
      gate.resolve(new Response());
    },
  };
}

describe('會籍失效', () => {
  it('首份會籍清單使較早的混合清單失效，後續相同清單不打斷合法讀取', async () => {
    const client = new QueryClient();
    const before = serve(client, mine, rooms, [second, open]);
    revokeGuildParties(client, account, lost, 'firstList');
    before.resolve();
    await expect(before.result).resolves.toEqual([second, open]);
    expect(before.read).toHaveBeenCalledOnce();

    const latest = serve(client, mine, [second, open]);
    const entering = serve(client, detail(second.id), second);
    revokeGuildParties(client, account, lost, 'list');
    revokeGuildParties(client, account, lost, 'list');
    latest.resolve();
    entering.resolve();
    await expect(latest.result).resolves.toEqual([second, open]);
    await expect(entering.result).resolves.toEqual(second);
    expect(latest.read).toHaveBeenCalledOnce();
    expect(entering.read).toHaveBeenCalledOnce();
  });

  it.each(['firstList', 'list', 'membership'] as const)(
    '還不知道所屬公會的詳情晚到時，以 %s 確認失去的公會重讀，乙會與公開房只讀一次',
    async (cause) => {
      const client = new QueryClient();
      const denied = new ApiError({ status: 404, code: 'PARTY_NOT_FOUND' });
      const reads = [
        serve(client, detail(first.id), first, denied),
        serve(client, detail(second.id), second),
        serve(client, detail(open.id), open),
      ];
      revokeGuildParties(client, account, lost, cause);
      for (const { resolve } of reads) resolve();
      const results = await Promise.allSettled(reads.map(({ result }) => result));
      expect(results).toMatchObject([
        { status: 'rejected', reason: denied },
        { status: 'fulfilled', value: second },
        { status: 'fulfilled', value: open },
      ]);
      expect(reads.map(({ read }) => read.mock.calls.length)).toEqual([2, 1, 1]);
      expect(client.getQueryData(detail(first.id))).toBeUndefined();
    },
  );

  it('降職前送出的詳情晚到時，只有仍帶管理權的那一份要重讀', async () => {
    const client = new QueryClient();
    const member = managed(first, { is_member: true, is_manager: false });
    const old = serve(client, detail(first.id), managed(first), member);
    const plain = serve(client, [...partyKeys.detail(first.id), 'entry', account], member);
    loseGuildRole(client, account, 'a');
    old.resolve();
    plain.resolve();
    await expect(old.result).resolves.toEqual(member);
    await expect(plain.result).resolves.toEqual(member);
    expect([old.read, plain.read].map((read) => read.mock.calls.length)).toEqual([2, 1]);
  });

  it.each(['尚無資料', '只有乙會', '兩會都有'])(
    '在隊與申請%s時，較早送出的回覆晚到也不恢復甲會',
    async (initial) => {
      const client = new QueryClient();
      const applications = [...partyKeys.myApplications(), account];
      const history = [...partyKeys.myHistory(), account];
      const previous =
        initial === '尚無資料' ? undefined : initial === '只有乙會' ? [second] : rooms;
      const apply = (item: typeof first) => ({ id: item.id, party: item });
      if (previous) {
        client.setQueryData(mine, previous);
        client.setQueryData(applications, previous.map(apply));
        client.setQueryData(history, { pages: [{ items: [{ party_id: first.id }] }] });
      }
      const kept = [second, open];
      const reads = [
        serve(client, mine, rooms, kept),
        serve(client, applications, rooms.map(apply), kept.map(apply)),
        serve(client, history, { pages: [{ items: [{ party_id: first.id }] }] }),
      ];
      const shown = vi.fn();
      const stop = client.getQueryCache().subscribe(({ query }) => {
        if (JSON.stringify(query.state.data ?? '').includes(first.id)) shown(query.queryKey);
      });
      revokeGuildParties(client, account, lost);
      shown.mockClear();
      for (const { resolve } of reads) resolve();
      await Promise.allSettled(reads.map(({ result }) => result));
      stop();
      expect(shown).not.toHaveBeenCalled();
      // 沒有畫面使用的清單只撤下甲會，不主動重讀。
      const expected = initial === '兩會都有' ? [second, open] : kept;
      expect(client.getQueryData(mine)).toEqual(expected);
      expect(client.getQueryData(applications)).toEqual(expected.map(apply));
      expect(client.getQueryData(history)).toBeUndefined();
    },
  );

  it('離線暫停的清單在失權後才送出時照常採用，不影響乙會已確認的詳情', async () => {
    const client = new QueryClient();
    client.setQueryData(detail(second.id), second);
    onlineManager.setOnline(false);
    const paused = serve(client, mine, [second, open]);
    try {
      expect(client.getQueryState(mine)?.fetchStatus).toBe('paused');
      revokeGuildParties(client, account, lost);
      expect(paused.read).not.toHaveBeenCalled();
      expect(client.getQueryData(detail(second.id))).toEqual(second);
    } finally {
      onlineManager.setOnline(true);
    }
    client.getQueryCache().onOnline();
    paused.resolve();
    await expect(paused.result).resolves.toEqual([second, open]);
    expect(paused.read).toHaveBeenCalledOnce();
  });

  it.each(['撤銷或訂閱被拒', '讀取 403', '讀取 404'])(
    '單房%s時清除該房所有私人資料，保留同會其他房與公開操作',
    async (event) => {
      const client = new QueryClient();
      const another = room(4, '同會另一房', { scope: 'GUILD', guild_id: 'a' });
      const list = [first, another, open];
      const joined = (item: typeof first) => seen(item, { is_member: true });
      const keys = (id: string) => [
        detail(id),
        [...partyKeys.applications(id), account],
        [...partyKeys.queue(id), account],
      ];
      const cancel = list.map((item) => {
        const stop = vi.fn();
        watchPartyEntry(client, account, item.id, stop);
        for (const key of keys(item.id))
          client.setQueryData(key, key[1] === 'detail' ? joined(item) : [item.id]);
        return stop;
      });
      client.setQueryData(mine, list);
      const applications = [...partyKeys.myApplications(), account];
      const pending = list.map((party) => ({ id: party.id, party }));
      client.setQueryData(applications, pending);
      if (event === '撤銷或訂閱被拒') revoke(client, first.id);
      else await refuse(client, first.id, Number(event.slice(-3)));
      for (const key of keys(first.id)) expect(client.getQueryData(key)).toBeUndefined();
      for (const item of [another, open])
        for (const key of keys(item.id))
          expect(client.getQueryData(key)).toEqual(key[1] === 'detail' ? joined(item) : [item.id]);
      expect(client.getQueryData(mine)).toEqual(list.slice(1));
      expect(client.getQueryData(applications)).toEqual(pending.slice(1));
      expect(cancel.map((fn) => fn.mock.calls.length)).toEqual([1, 0, 0]);
    },
  );

  it.each([403, 404])('公開房讀取 %i 時撤下同房申請，保留其他申請及其他房間', async (status) => {
    const client = new QueryClient();
    const applications = [...partyKeys.myApplications(), account];
    const pending = [open, first].map((party) => ({ id: party.id, party }));
    client.setQueryData(applications, pending);
    client.setQueryData(mine, [second]);
    client.setQueryData(detail(open.id), open);
    await refuse(client, open.id, status);
    expect(client.getQueryData(applications)).toEqual([pending[1]]);
    expect(client.getQueryData(detail(open.id))).toBeUndefined();
    expect(client.getQueryData(mine)).toEqual([second]);
  });

  it('詳情改為要求密碼時撤下該房在隊與申請，保留其他房間及輸入密碼的操作', async () => {
    const client = new QueryClient();
    const applications = [...partyKeys.myApplications(), account];
    const pending = [open, second].map((party) => ({ id: party.id, party }));
    client.setQueryData(mine, rooms);
    client.setQueryData(applications, pending);
    client.setQueryData(detail(open.id), open);
    const cancel = vi.fn();
    watchPartyEntry(client, account, open.id, cancel);
    await refuse(client, open.id, 403, 'PARTY_PASSWORD_REQUIRED');
    expect(client.getQueryData(detail(open.id))).toBeUndefined();
    expect(client.getQueryData(mine)).toEqual([first, second]);
    expect(client.getQueryData(applications)).toEqual([pending[1]]);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('降職收起本人管理的房間，保留沒有管理權的房間、本人申請、在隊資料和其他公會待審', () => {
    const client = new QueryClient();
    client.setQueryData(mine, rooms);
    const joined = room(4, '在隊的甲會房', { scope: 'GUILD', guild_id: 'a' });
    const plain = room(5, '沒有管理權的甲會房', { scope: 'GUILD', guild_id: 'a' });
    const details = [
      ...rooms.map((item) => managed(item)),
      managed(joined, { is_member: true }),
      managed(plain, { is_member: true, is_manager: false }),
    ];
    for (const item of details) {
      client.setQueryData(detail(item.id), item);
      client.setQueryData([...partyKeys.applications(item.id), account], ['本人']);
      client.setQueryData([...partyKeys.queue(item.id), account], ['申請人']);
    }
    loseGuildRole(client, account, 'a');
    expect(client.getQueryData(mine)).toEqual(rooms);
    expect(details.map(({ id }) => client.getQueryData(detail(id)))).toEqual([
      undefined,
      details[1],
      details[2],
      undefined,
      details[4],
    ]);
    for (const item of details) {
      expect(client.getQueryData([...partyKeys.applications(item.id), account])).toEqual(['本人']);
      expect(client.getQueryData([...partyKeys.queue(item.id), account])).toEqual(
        item.guild_id === 'a' ? undefined : ['申請人'],
      );
    }
  });

  it('同一次降職只收起一次，復職、重新連線或換人後再降職仍要收起', () => {
    const client = new QueryClient();
    const party = managed(first);
    /** 本人仍可管理的房間是否被收起。 */
    function hides(event: () => void) {
      client.setQueryData(detail(first.id), party);
      event();
      return client.getQueryData(detail(first.id)) === undefined;
    }
    const demote = (guild = 'a') => {
      loseGuildRole(client, account, guild);
    };
    expect(hides(demote)).toBe(true);
    expect(hides(demote)).toBe(false);
    // 其他公會的降職與復職不影響甲會。
    expect(
      hides(() => {
        demote('b');
        regainGuildRole(client, account, 'b');
        demote();
      }),
    ).toBe(false);
    const cleared = [
      () => {
        regainGuildRole(client, account, 'a');
      },
      () => {
        regainGuildRole(client, account);
      },
      () => {
        clearPreviousAccount(client, null);
        client.setQueryData(detail(first.id), party);
      },
    ];
    for (const clear of cleared) {
      expect(
        hides(() => {
          clear();
          demote();
        }),
      ).toBe(true);
      expect(hides(demote)).toBe(false);
    }
  });

  it.each([
    ['在隊', { is_member: true }, true],
    ['管理', { is_manager: true }, true],
    ['看房', { is_visitor: true }, true],
    ['待審', { has_pending_application: true }, false],
    ['沒有任何', {}, false],
  ] as const)('單房撤銷時，詳情仍顯示%s資格才收起', (_, viewer, hidden) => {
    const client = new QueryClient();
    const party = seen(open, viewer);
    client.setQueryData(detail(open.id), party);
    revoke(client, open.id);
    expect(client.getQueryData(detail(open.id))).toEqual(hidden ? undefined : party);
    // 沒有收起時也要重讀確認。
    if (!hidden) expect(client.getQueryState(detail(open.id))?.isInvalidated).toBe(true);
  });

  it.each(['申請後', '申請前'])(
    '%s送出的詳情在看房撤銷後才收到，只重讀仍帶看房資格的那一份',
    async (sent) => {
      const client = new QueryClient();
      const pending = seen(open, { has_pending_application: true });
      const reading =
        sent === '申請後'
          ? serve(client, detail(open.id), pending)
          : serve(client, detail(open.id), seen(open, { is_visitor: true }), pending);
      revoke(client, open.id);
      reading.resolve();
      await expect(reading.result).resolves.toEqual(pending);
      expect(reading.read).toHaveBeenCalledTimes(sent === '申請後' ? 1 : 2);
    },
  );

  it('關房造成的撤銷不影響已列為關閉的房間，仍撤下開放中的房間與隊聊', async () => {
    const client = new QueryClient();
    const closed = room(4, '最近關閉的甲會房', {
      scope: 'GUILD',
      guild_id: 'a',
      status: 'CLOSED',
    });
    const ended = seen(closed, { is_member: true });
    client.setQueryData(mine, [closed, first, second]);
    client.setQueryData(detail(closed.id), ended);
    expect(revokeChat(client, closed.id)).toBe(false);
    expect(revokeChat(client, closed.id, first.id)).toBe(true);
    expect(client.getQueryData(mine)).toEqual([closed, { ...first, revoked: true }, second]);
    revoke(client, closed.id, first.id);
    expect(client.getQueryData(mine)).toEqual([closed, second]);
    expect(client.getQueryData(detail(closed.id))).toEqual(ended);

    const late = serve(client, mine, [closed, first, second], [closed, second]);
    revokeChat(client, closed.id, first.id);
    revoke(client, closed.id, first.id);
    late.resolve();
    await expect(late.result).resolves.toEqual([closed, second]);
  });

  it.each([null, 'current'])('確認身分為 %s 後只保留可公開閱讀、無個人資格的房間', (current) => {
    const client = new QueryClient();
    const publicRoom = party(10);
    const personal = [
      party(11, { requires_password: true }),
      party(12, { status: 'HIDDEN' }),
      ...Object.keys(publicRoom.viewer).map((field, i) =>
        party(13 + i, { viewer: { ...publicRoom.viewer, [field]: true } }),
      ),
    ];
    for (const item of [publicRoom, ...personal]) client.setQueryData(detail(item.id), item);
    clearPreviousAccount(client, current);
    for (const item of personal) expect(client.getQueryData(detail(item.id))).toBeUndefined();
    expect(client.getQueryData(detail(publicRoom.id))).toEqual(publicRoom);
  });
  it('換人清除公開房的私人資料，保留公開列表及目前帳號的申請', () => {
    const client = new QueryClient();
    const lobby = [...partyKeys.lists(), {}];
    client.setQueryData(lobby, { pages: [{ items: [open] }] });
    const old = [
      detail(open.id),
      [...partyKeys.queue(open.id), account],
      [...partyKeys.applications(open.id), account],
    ];
    client.setQueryData(detail(open.id), { ...open, viewer: { is_manager: true } });
    for (const key of old.slice(1)) client.setQueryData(key, ['前次的申請人']);
    const active = [...partyKeys.applications(open.id), 'current'];
    client.setQueryData(active, ['有效的申請']);
    clearPreviousAccount(client, 'current');
    for (const key of old) expect(client.getQueryData(key)).toBeUndefined();
    expect(client.getQueryData(active)).toEqual(['有效的申請']);
    expect(client.getQueryData(lobby)).toEqual({ pages: [{ items: [open] }] });
  });
  it('只撤銷單房時保留同會其他房間和無關公會，登出才移除原帳號的待審清單', () => {
    const client = new QueryClient();
    const another = room(4, '同會其他房間', { scope: 'GUILD', guild_id: 'a' });
    for (const item of [...rooms, another]) {
      client.setQueryData(detail(item.id), managed(item));
      client.setQueryData([...partyKeys.queue(item.id), account], ['申請人']);
    }
    revoke(client, first.id);
    expect(client.getQueryData(detail(first.id))).toBeUndefined();
    expect(client.getQueryData([...partyKeys.queue(first.id), account])).toBeUndefined();
    expect(client.getQueryData(detail(another.id))).toEqual(managed(another));
    expect(client.getQueryData(detail(second.id))).toEqual(managed(second));
    clearPreviousAccount(client, null);
    expect(client.getQueryData([...partyKeys.queue(another.id), account])).toBeUndefined();
    expect(client.getQueryData(detail(second.id))).toBeUndefined();
    expect(client.getQueryData(detail(open.id))).toBeUndefined();
  });
  it('已經顯示時撤下甲會資料和申請人，保留乙會、公開房和其他帳號', () => {
    const client = new QueryClient();
    client.setQueryData(mine, rooms);
    client.setQueryData([...partyKeys.myRooms(), 'another'], rooms);
    for (const item of rooms) {
      client.setQueryData(detail(item.id), item);
      client.setQueryData([...partyKeys.queue(item.id), account], ['申請人']);
    }
    revokeGuildParties(client, account, lost);
    expect(client.getQueryData(mine)).toEqual([second, open]);
    expect(client.getQueryData([...partyKeys.myRooms(), 'another'])).toEqual(rooms);
    expect(client.getQueryData([...partyKeys.queue(first.id), account])).toBeUndefined();
    for (const item of [second, open]) {
      expect(client.getQueryData(detail(item.id))).toEqual(item);
      expect(client.getQueryData([...partyKeys.queue(item.id), account])).toEqual(['申請人']);
    }
  });

  it('輸入密碼時作廢受影響的視窗，保留公開房、乙會及降職後的一般會員操作', () => {
    const client = new QueryClient();
    const operations = rooms.map((item) => {
      client.setQueryData(detail(item.id), managed(item, { is_manager: false }));
      const cancel = vi.fn();
      const stop = watchPartyEntry(client, account, item.id, cancel);
      return { cancel, stop };
    });
    loseGuildRole(client, account, 'a');
    expect(operations.every(({ cancel }) => !cancel.mock.calls.length)).toBe(true);
    revokeGuildParties(client, account, lost);
    expect(operations.map(({ cancel }) => cancel.mock.calls.length)).toEqual([1, 0, 0]);
    for (const operation of operations) operation.stop();
  });

  it('等待作廢的操作只取消一次，移除監聽後不影響下一次開窗', async () => {
    const client = new QueryClient();
    const pending = pendingResponse();
    const cancel = vi.fn();
    const stop = watchPartyEntry(client, account, first.id, cancel);
    const entered = vi.fn();
    const done = pending.promise.then(() => {
      if (!cancel.mock.calls.length) entered();
    });
    revokeGuildParties(client, account, lost);
    stop();
    const next = vi.fn();
    const close = watchPartyEntry(client, account, first.id, next);
    pending.resolve(new Response());
    await done;
    expect(entered).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    close();
    revokeGuildParties(client, account, lost);
    expect(cancel).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
  });
});
