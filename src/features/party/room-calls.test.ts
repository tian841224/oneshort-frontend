import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import contractText from '../../contract/openapi.json?raw';
import { server } from '../../mocks/server';
import { ApiError, canRead, type ErrorCode, readCurrent } from '../../shared/api';
import { base, limited, pendingResponse, problem } from '../identity/fixtures';
import { acceptParty, type JoinedRoom, partyKeys, roomsVersion } from './access';
import { roomApi } from './api';
import { application, party, room, slotId } from './fixtures';
import { readWithLimit } from './read-limit';
import type { Party } from './room';
import { callRoom, readPartyMessages, type RoomArguments, type RoomOperation } from './room-calls';

interface Operation {
  id: string;
  method: string;
  path: string;
}
// 直接讀契約快照，不經過被測的對照表，避免兩邊一起漏掉。
const { paths } = JSON.parse(contractText) as {
  paths: Record<string, Record<string, { operationId: string }>>;
};
const contract: Operation[] = Object.entries(paths)
  .flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, { operationId: id }]) => ({
      id,
      method: method.toUpperCase(),
      path,
    })),
  )
  .filter(({ path }) => path.includes('{partyId}'))
  // members/me 要先於 members/{memberId} 比對。
  .sort((a, b) => a.path.split('{').length - b.path.split('{').length);

/** 契約提供、前端還沒使用的 API。開始使用時移到 roomApi。 */
const unused = ['partyAddSlot', 'partyDeleteSlot'];

const account = 'account';
const before = party(1, { scope: 'GUILD', guild_id: 'guild', channel: '16' });
const { id } = before;
const other = room(2, '別隊龍王團');
const detail = [...partyKeys.detail(id), account];
const queue = [...partyKeys.queue(id), account];
const messages = ['messages', id, account];
const mine = [...partyKeys.myRooms(), account];
const key = 'key';
const { signal } = new AbortController();
const entrant = { character_id: 'character' };

/** 每個操作的參數。roomApi 新增項目時，這裡缺少就無法通過型別檢查。 */
const calls: { [Name in RoomOperation]: RoomArguments<Name> } = {
  partyGetParty: [id, signal],
  partyUpdateParty: [id, { hidden: true }, key],
  partyReplaceParty: [id, { revision: 1, base_slots: [], slots: [] }, key],
  partyCloseParty: [id, key],
  partyUpdateSlot: [id, slotId(5), { is_open: false }, key],
  partyListApplications: [id, signal],
  partyApply: [id, entrant, key],
  partyReviewApplication: [id, 'application', 'accept', key],
  partyCancelApplication: [id, 'application', key],
  partyJoinParty: [id, { ...entrant, slot_id: slotId(5) }, key],
  partyLeaveParty: [id, undefined, key],
  partyKickMember: [id, 'member', key],
  partyEnterQuickParty: [id, entrant, key],
  partyVerifyPassword: [id, { password: 'maple' }, key],
  partyLeaveVisit: [id, key],
  partyConfirmLiveness: [id, key],
  messagingListPartyMessages: [id, signal],
};
const names = Object.keys(calls) as RoomOperation[];

type Viewer = Partial<Party['viewer']>;
/** 執行操作前的資格。 */
function viewerOf(name: RoomOperation): Viewer {
  switch (name) {
    case 'partyApply':
    case 'partyJoinParty':
    case 'partyEnterQuickParty':
    case 'partyVerifyPassword':
    case 'partyLeaveVisit':
      return { is_visitor: true };
    case 'partyCancelApplication':
      return { has_pending_application: true };
    case 'partyGetParty':
    case 'partyLeaveParty':
    case 'partyConfirmLiveness':
    case 'messagingListPartyMessages':
      return { is_member: true };
    default:
      return { is_manager: true };
  }
}
function seen(viewer: Viewer) {
  return { ...before, viewer: { ...before.viewer, ...viewer } };
}

type Reply = () => Response | Promise<Response>;

/**
 * 顯示中的房間、待審名單與在隊清單，以真正的 API 送出操作。詳情的讀取方式同 usePartyOptions，
 * 不含身分核對。未指定 reply 的操作不會送出。
 */
function open(name: RoomOperation, { loaded = true } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const viewer = viewerOf(name);
  const read = vi.fn<Reply>(() => HttpResponse.json(seen(viewer)));
  const reply = vi.fn<Reply>();
  const sent: string[] = [];
  server.use(
    http.all(base + '/parties/:partyId/*', respond),
    http.all(base + '/parties/:partyId', respond),
  );
  function respond({ request }: { request: Request }) {
    const path = request.url.replace(base, '').split('?')[0];
    const found = contract.find(
      (item) =>
        item.method === request.method &&
        new RegExp('^' + item.path.replace(/{\w+}/g, '[^/]+') + '$').test(path ?? ''),
    );
    sent.push(found?.id ?? request.url);
    return found?.id === 'partyGetParty' && name !== 'partyGetParty' ? read() : reply();
  }
  const options = {
    queryKey: detail,
    enabled: canRead,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      let rooms = 0;
      const found = await readCurrent(client, detail, () => {
        rooms = roomsVersion(client, account);
        return callRoom(client, account, 'partyGetParty', [id, signal], {
          queryKey: detail,
          through: (send) => readWithLimit(client, detail, signal, send),
        });
      });
      acceptParty(client, account, found, rooms);
      return found;
    },
  };
  client.setQueryData<JoinedRoom[]>(mine, [
    room(1, before.title, { scope: 'GUILD', guild_id: 'guild' }),
    other,
  ]);
  if (viewer.is_manager) client.setQueryData(queue, [application({} as never, 5)]);
  if (loaded) client.setQueryData(detail, seen(viewer));
  const observer = new QueryObserver(client, { ...options, staleTime: loaded ? Infinity : 0 });
  const stop = observer.subscribe(() => undefined);
  stops.push(() => {
    stop();
    client.clear();
  });

  /** 送出操作並回傳結果。讀取由各自的查詢送出。 */
  function run(): Promise<unknown> {
    if (name === 'partyGetParty') return client.query({ ...options, staleTime: 0 });
    if (name === 'partyListApplications') {
      return client.query({
        queryKey: queue,
        queryFn: ({ signal }) => callRoom(client, account, name, [id, signal], { queryKey: queue }),
      });
    }
    if (name === 'messagingListPartyMessages') {
      return client.query({
        queryKey: messages,
        queryFn: ({ signal }) => readPartyMessages(client, { id, account }, messages, signal),
      });
    }
    return callRoom(client, account, name, calls[name]);
  }
  /** 房間目前的樣子。 */
  function state() {
    const joined = client.getQueryData<JoinedRoom[]>(mine)?.find((item) => item.id === id);
    return {
      room: client.getQueryData(detail) !== undefined,
      queue: client.getQueryData(queue) !== undefined,
      joined: joined ? (joined.revoked ? '撤下隊聊' : '保留') : '移除',
    };
  }
  const shownQueue = viewer.is_manager === true;
  return { client, read, reply, sent, run, state, viewer, shownQueue };
}
const stops: (() => void)[] = [];

const whole = { room: false, queue: false, joined: '移除' };
const hidden = { room: false, queue: false, joined: '保留' };
const chat = { room: true, joined: '撤下隊聊' };
const kept = { room: true, joined: '保留' };

/** 後端以各種理由拒絕時，房間應有的樣子。逐項列出，不由被測的程式推得。 */
const refusals: Record<RoomOperation, Record<'ACCESS_FORBIDDEN' | 'PARTY_NOT_FOUND', object>> = {
  partyGetParty: { ACCESS_FORBIDDEN: whole, PARTY_NOT_FOUND: whole },
  partyUpdateParty: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyReplaceParty: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyCloseParty: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyUpdateSlot: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyListApplications: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyApply: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyReviewApplication: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyCancelApplication: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyJoinParty: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyLeaveParty: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyKickMember: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyEnterQuickParty: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyVerifyPassword: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyLeaveVisit: { ACCESS_FORBIDDEN: hidden, PARTY_NOT_FOUND: whole },
  partyConfirmLiveness: { ACCESS_FORBIDDEN: kept, PARTY_NOT_FOUND: whole },
  messagingListPartyMessages: { ACCESS_FORBIDDEN: chat, PARTY_NOT_FOUND: chat },
};

/** 登入或帳號狀態的拒絕無法確認還有沒有資格，不留著舊內容。隊聊歷史只撤下隊聊。 */
const identityRefusals = [
  [401, 'ACCESS_SESSION_REQUIRED'],
  [403, 'ACCESS_MEMBER_REQUIRED'],
  [403, 'IDENTITY_ACCOUNT_BANNED'],
] as const;

const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.useRealTimers();
});

describe('帶房間編號的 API 都經過同一個入口', () => {
  it('契約中的每一支都列在 roomApi，或明確列為還沒使用', () => {
    const listed = [...Object.keys(roomApi), ...unused];
    expect(listed.sort()).toEqual(contract.map(({ id }) => id).sort());
    expect(names.sort()).toEqual(Object.keys(roomApi).sort());
  });

  it('只有 party/api.ts 使用這些路徑，也只有 room-calls.ts 使用 roomApi', () => {
    const files = Object.entries(
      import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
        query: '?raw',
        import: 'default',
        eager: true,
      }),
    ).filter(([file]) => !file.startsWith('/src/contract/'));
    expect(files.length).toBeGreaterThan(100);
    const using = (text: string) =>
      files.filter(([, source]) => source.includes(text)).map(([file]) => file);
    // api 的路徑由契約型別限制，只能照契約的寫法。
    expect(using('/parties/{partyId}')).toEqual(['/src/features/party/api.ts']);
    expect(using('roomApi')).toEqual([
      '/src/features/party/api.ts',
      '/src/features/party/room-calls.ts',
    ]);
    const source = files.find(([file]) => file.endsWith('/party/api.ts'))?.[1] ?? '';
    const functions = source.split(/\n(?=(?:export )?(?:async )?function )/);
    const exported = functions.filter(
      (text) => text.startsWith('export') && text.includes("'/parties/{partyId}"),
    );
    expect(exported).toEqual([]);
  });

  it.each(names)('%s 送到契約中同名的 API', async (name) => {
    const { reply, run, sent } = open(name);
    reply.mockImplementation(() => HttpResponse.json({ ...before, items: [] }));
    await run();
    expect(sent[0]).toBe(name);
  });
});

describe('遭拒且重讀受限', () => {
  it.each(
    names.flatMap((name) => [
      [name, 403, 'ACCESS_FORBIDDEN', refusals[name].ACCESS_FORBIDDEN] as const,
      [name, 404, 'PARTY_NOT_FOUND', refusals[name].PARTY_NOT_FOUND] as const,
      ...identityRefusals.map(
        ([status, code]) =>
          [name, status, code, name === 'messagingListPartyMessages' ? chat : whole] as const,
      ),
    ]),
  )('%s 收到 %i %s', async (name, status, code, outcome) => {
    const page = open(name);
    const { client, read, reply, run, state, viewer, shownQueue } = page;
    // 遭拒前送出的詳情，遭拒後才回覆。
    const late = pendingResponse();
    const after = { ...seen({}), channel: null };
    const writes = reply.mockImplementation(() => problem(status, code));
    read
      .mockImplementationOnce(() => late.promise)
      .mockImplementationOnce(() => limited())
      .mockImplementation(() => HttpResponse.json(after));
    if (name !== 'partyGetParty') void client.invalidateQueries({ queryKey: detail });
    const revived = vi.fn();
    let refused = false;
    client.getQueryCache().subscribe(() => {
      if (refused && client.getQueryData<Party>(detail)?.channel === '16') revived();
    });

    await expect(run()).rejects.toMatchObject({ status, code });
    const expected = outcome as { room: boolean };
    refused = !expected.room;
    expect(state()).toMatchObject({ ...expected, ...(expected.room && { queue: shownQueue }) });
    late.resolve(HttpResponse.json(seen(viewer)));
    await settle(1000);
    expect(state()).toMatchObject(expected);
    expect(revived).not.toHaveBeenCalled();
    expect(writes).toHaveBeenCalledOnce();

    // 期滿補讀一次，之後不再重試。
    const reads = read.mock.calls.length;
    expect(reads).toBeLessThanOrEqual(2);
    await settle(31_000);
    const final = read.mock.calls.length;
    await settle(120_000);
    expect(read).toHaveBeenCalledTimes(final);
    expect(writes).toHaveBeenCalledOnce();
    if (!expected.room && name !== 'partyGetParty') {
      expect(reads).toBe(2);
      expect(final).toBe(3);
      expect(client.getQueryData(detail)).toMatchObject({ channel: null });
    }
    expect(revived).not.toHaveBeenCalled();
  });
});

describe('不代表失去資格的回覆', () => {
  const join = ['partyJoinParty', 'partyApply', 'partyEnterQuickParty'] as const;
  const cases: [RoomOperation, number, ErrorCode][] = [
    ['partyCancelApplication', 404, 'PARTY_APPLICATION_NOT_FOUND'],
    ['partyReviewApplication', 404, 'PARTY_APPLICATION_NOT_FOUND'],
    ['partyKickMember', 404, 'PARTY_MEMBER_NOT_FOUND'],
    ['partyUpdateSlot', 404, 'PARTY_SLOT_NOT_FOUND'],
    ['partyUpdateSlot', 404, 'IDENTITY_CHARACTER_NOT_FOUND'],
    ['partyReplaceParty', 404, 'PARTY_SLOT_NOT_FOUND'],
    ['partyConfirmLiveness', 404, 'PARTY_IDLE_ACTION_EXPIRED'],
    ['partyConfirmLiveness', 403, 'ACCESS_FORBIDDEN'],
    ...join.flatMap((name): [RoomOperation, number, ErrorCode][] => [
      [name, 403, 'PARTY_KICK_LIMIT_REACHED'],
      [name, 403, 'PARTY_GUEST_NOT_ALLOWED'],
      [name, 403, 'PARTY_UNLINKED_NOT_ALLOWED'],
      [name, 403, 'PARTY_PASSWORD_INCORRECT'],
    ]),
    ['partyVerifyPassword', 403, 'PARTY_PASSWORD_INCORRECT'],
    ...names.flatMap((name): [RoomOperation, number, ErrorCode][] => [
      [name, 409, 'PARTY_REVISION_CONFLICT'],
      [name, 500, 'SYSTEM_INTERNAL_ERROR'],
    ]),
  ];
  it.each(cases)('%s 收到 %i %s 時保留房間，最多重讀一次', async (name, status, code) => {
    const { client, read, reply, run, state, shownQueue } = open(name);
    reply.mockImplementation(() => problem(status, code));
    read.mockImplementation(() => limited());
    await expect(run()).rejects.toMatchObject({ status, code });
    const shown = { ...kept, queue: shownQueue };
    expect(state()).toEqual(shown);
    await settle(1000);
    expect(state()).toEqual(shown);
    expect(read.mock.calls.length).toBeLessThanOrEqual(1);
    expect(client.getQueryData(detail)).toMatchObject({ channel: '16' });
    expect(reply).toHaveBeenCalledOnce();
  });

  it('沒有收到回覆時保留房間', async () => {
    const { reply, run, state } = open('partyKickMember');
    reply.mockImplementation(() => HttpResponse.error());
    await expect(run()).rejects.toThrow();
    expect(state()).toEqual({ ...kept, queue: true });
  });
});

it.each(names.filter((name) => viewerOf(name).is_manager))(
  '詳情已經沒有管理權時，%s 被拒不再收起一次',
  async (name) => {
    const { client, read, reply, run, state } = open(name);
    client.setQueryData(detail, seen({ is_member: true }));
    reply.mockImplementation(() => problem(403, 'ACCESS_FORBIDDEN'));
    read.mockImplementation(() => limited());
    await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(state()).toMatchObject(kept);
    await settle(1000);
    expect(state()).toMatchObject(kept);
    expect(read.mock.calls.length).toBeLessThanOrEqual(1);
  },
);

it('分不出原因的拒絕當成看不到整間房', async () => {
  const { reply, run, state } = open('partyUpdateSlot');
  reply.mockImplementation(() => new HttpResponse('', { status: 404 }));
  await expect(run()).rejects.toBeInstanceOf(ApiError);
  expect(state()).toMatchObject(whole);
});

it.each(['partyJoinParty', 'partyApply', 'partyEnterQuickParty'] as const)(
  '%s 改為需要密碼時收起房間，保留在隊的房間',
  async (name) => {
    const { read, reply, run, state } = open(name);
    reply.mockImplementation(() => problem(403, 'PARTY_PASSWORD_REQUIRED'));
    read.mockImplementation(() => limited());
    await expect(run()).rejects.toMatchObject({ code: 'PARTY_PASSWORD_REQUIRED' });
    expect(state()).toMatchObject(hidden);
  },
);

describe('成功後本人失去的資格', () => {
  const cases: [RoomOperation, string, object][] = [
    ['partyApply', '送出申請', hidden],
    ['partyLeaveVisit', '離開看房', hidden],
    ['partyLeaveParty', '離隊', whole],
    ['partyCloseParty', '關房', { ...hidden, joined: '撤下隊聊' }],
  ];
  it.each(cases)('%s：%s後收起房間，重讀受限也不恢復', async (name, _, expected) => {
    const { read, reply, run, state, client } = open(name);
    reply.mockImplementation(() => HttpResponse.json({ status: 'PENDING' }));
    read.mockImplementation(() => limited());
    await run();
    await settle(1000);
    expect(state()).toMatchObject(expected);
    expect(client.getQueryData(detail)).toBeUndefined();
  });

  it.each(cases)('%s：%s前送出的詳情晚到也不採用', async (name) => {
    const { client, read, reply, run, viewer } = open(name, { loaded: false });
    const late = pendingResponse();
    const write = pendingResponse();
    read.mockReset();
    read.mockImplementationOnce(() => late.promise);
    read.mockImplementation(() => HttpResponse.json(seen({})));
    reply.mockImplementation(() => write.promise);
    const adopted = vi.fn();
    client.getQueryCache().subscribe(() => {
      const data = client.getQueryData<Party>(detail);
      if (data && Object.values(data.viewer).some(Boolean)) adopted();
    });
    await client.invalidateQueries({ queryKey: detail, refetchType: 'none' });
    await vi.waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
    });
    const done = run();
    await vi.waitFor(() => {
      expect(reply).toHaveBeenCalledOnce();
    });
    write.resolve(HttpResponse.json({ status: 'PENDING' }));
    await settle(100);
    late.resolve(HttpResponse.json(seen(viewer)));
    await done;
    await settle(1000);
    expect(adopted).not.toHaveBeenCalled();
    if (name === 'partyLeaveVisit' || name === 'partyCloseParty') return;
    expect(client.getQueryData(detail)).toMatchObject({ viewer: seen({}).viewer });
  });

  it('角色早已不在隊，和離隊成功相同', async () => {
    const { read, reply, run, state } = open('partyLeaveParty');
    reply.mockImplementation(() => problem(404, 'PARTY_MEMBER_NOT_FOUND'));
    read.mockImplementation(() => limited());
    await expect(run()).rejects.toMatchObject({ code: 'PARTY_MEMBER_NOT_FOUND' });
    expect(state()).toMatchObject(whole);
  });
});
