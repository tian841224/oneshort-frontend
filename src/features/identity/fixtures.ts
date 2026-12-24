import { http, HttpResponse } from 'msw';
import { vi } from 'vitest';
import type { components } from '../../contract/openapi.gen';
import { server } from '../../mocks/server';
import type { ErrorCode } from '../../shared/api';

export const base = 'http://localhost:8080/api/v3';
export const profile = { name: '雨音', job_class_id: 0, level: 1 };
export const created: components['schemas']['IdentityGuestSessionResponse'] = {
  account: { id: '01a23ecd-c647-7234-ba54-08e800177607', kind: 'GUEST' },
  character: { ...profile, player_code: null, id: '01a23ecd-c633-7065-999b-7083917dde3e' },
};
export const guest = {
  account: { ...created.account, account_name: null },
  character: {
    ...created.character,
    icon_version: null,
    updated_at: '2026-12-20T00:00:00Z',
  },
  login_methods: { discord: false, pin: false },
  session: { absolute_expires_at: null, expires_at: '2026-12-24T00:00:00Z' },
} satisfies components['schemas']['IdentityMeResponse'];
export const renamed = {
  ...guest,
  character: { ...guest.character, name: '新暱稱' },
} satisfies components['schemas']['IdentityMeResponse'];
export const otherAccount = {
  ...guest,
  account: { ...guest.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b1' },
} satisfies components['schemas']['IdentityMeResponse'];
export const otherCharacter = {
  ...guest,
  character: { ...guest.character, id: '01a23ecd-f77d-73a1-92aa-2f1968358d0b' },
} satisfies components['schemas']['IdentityMeResponse'];
export const member: components['schemas']['IdentityMeResponse'] = {
  ...guest,
  account: { ...guest.account, kind: 'MEMBER' },
  character: null,
  login_methods: { discord: true, pin: false },
};

/** field 是後端指出的錯誤欄位。 */
export function problem(status: number, code: ErrorCode, field?: string) {
  const body: components['schemas']['Problem'] = {
    type: 'about:blank',
    title: '測試錯誤',
    status,
    code,
    detail: '',
    ...(field && { errors: [{ field, code, message: '' }] }),
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

export function pendingResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}

type Me = components['schemas']['IdentityMeResponse'];
type Role = components['schemas']['IdentityCharacterResponse'];
type Update = components['schemas']['IdentityUpdateCharacterRequest'];
type Reply = Response | Promise<Response>;

function role(id: string, data: Partial<Role>): Role {
  return {
    ...guest.character,
    id: '01a23ecd-c647-7234-ba54-08e8001776' + id,
    is_active: true,
    is_primary: false,
    created_at: '2026-12-20T00:00:00Z',
    ...data,
  };
}
export const roles = {
  hoshino: role('01', {
    name: '星野凜',
    player_code: 'AB123456',
    job_class_id: 232,
    level: 156,
    is_primary: true,
  }),
  aoi: role('02', { name: '青嵐', player_code: 'XY987654', job_class_id: 112, level: 178 }),
  amane: role('03', { name: '雨音', job_class_id: 312, level: 45 }),
  shimo: role('04', {
    name: '霜月',
    player_code: 'GH305912',
    job_class_id: 412,
    level: 98,
    is_active: false,
  }),
};

function currentRole(item: Role): NonNullable<Me['character']> {
  return {
    id: item.id,
    name: item.name,
    player_code: item.player_code,
    job_class_id: item.job_class_id,
    level: item.level,
    icon_version: item.icon_version,
    updated_at: item.updated_at,
  };
}

/** 會員的角色端點。預設依送出的內容更新清單，個別測試以 mockImplementationOnce 改成失敗。 */
export function serveMember({
  items = [roles.hoshino, roles.aoi],
  current = roles.hoshino,
  account = {},
  login_methods = { discord: true, pin: true },
}: {
  items?: Role[];
  current?: Role | null;
  account?: Partial<Me['account']>;
  login_methods?: Me['login_methods'];
} = {}) {
  const me: Me = {
    ...member,
    account: { ...member.account, account_name: 'MAPLE7', ...account },
    character: current && currentRole(current),
    login_methods,
  };
  const state = { items, signedIn: true, me };
  function save(id: string, change: Partial<Role>) {
    const saved = state.items.find((item) => item.id === id);
    if (!saved) return problem(404, 'IDENTITY_CHARACTER_NOT_FOUND');
    const next = { ...saved, ...change };
    state.items = state.items.map((item) => (item.id === id ? next : item));
    if (state.me.character?.id === id)
      state.me = { ...state.me, character: next.is_active ? currentRole(next) : null };
    return next;
  }
  const reply = (saved: Role | Response, wrap = (item: Role): object => item) =>
    saved instanceof Response ? saved : HttpResponse.json(wrap(saved));
  const change = vi.fn<(id: string, key: string | null) => Reply>((id) => {
    state.items = state.items.map((item) => ({ ...item, is_primary: item.id === id }));
    const target = save(id, {});
    if (!(target instanceof Response)) state.me = { ...state.me, character: currentRole(target) };
    return reply(target, (character) => ({ character }));
  });
  const update = vi.fn<(id: string, body: Update, key: string | null) => Reply>((id, body) => {
    return reply(save(id, body));
  });
  const remove = vi.fn<(id: string, key: string | null) => Reply>((id) => {
    const target = save(id, { is_active: false, is_primary: false, player_code: null });
    return target instanceof Response ? target : new HttpResponse(null, { status: 204 });
  });
  const create = vi.fn<
    (body: components['schemas']['IdentityCreateCharacterRequest'], key: string | null) => Reply
  >((body) => {
    const first = !state.items.some((item) => item.is_active);
    const added = role('0' + String(state.items.length + 5), {
      name: body.name,
      player_code: body.player_code,
      job_class_id: body.job_class_id,
      level: body.level,
      is_primary: first,
    });
    state.items = [...state.items, added];
    if (first) state.me = { ...state.me, character: currentRole(added) };
    return HttpResponse.json(added, { status: 201 });
  });
  const list = vi.fn<() => Reply>(() =>
    HttpResponse.json({ items: state.items, next_cursor: null }),
  );
  const signedOut = () => {
    state.signedIn = false;
    return new HttpResponse(null, { status: 204, headers: { 'X-Oneshort-Session': 'changed' } });
  };
  const pin = vi.fn<(body: components['schemas']['IdentityUpdatePINRequest']) => Reply>((body) => {
    if (state.me.login_methods.pin) return signedOut();
    state.me = {
      ...state.me,
      account: { ...state.me.account, account_name: body.account_name ?? null },
      login_methods: { ...state.me.login_methods, pin: true },
    };
    return new HttpResponse(null, { status: 204 });
  });
  const setDiscord = (discord: boolean) => {
    state.me = { ...state.me, login_methods: { ...state.me.login_methods, discord } };
    return state.me.login_methods;
  };
  const link = vi.fn<
    (body: components['schemas']['IdentityLinkDiscordRequest'], key: string | null) => Reply
  >(() => HttpResponse.json({ login_methods: setDiscord(true) }));
  const unlink = vi.fn<(key: string | null) => Reply>(() => {
    if (!state.me.login_methods.pin) return problem(409, 'IDENTITY_LAST_LOGIN_METHOD');
    setDiscord(false);
    return new HttpResponse(null, { status: 204 });
  });
  const url = base + '/me/characters';
  const key = (request: Request) => request.headers.get('Idempotency-Key');
  server.use(
    http.get(base + '/me', () =>
      state.signedIn ? HttpResponse.json(state.me) : problem(401, 'ACCESS_SESSION_REQUIRED'),
    ),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({
        items: [
          { id: 0, name: '初心者' },
          { id: 112, name: '英雄' },
          { id: 232, name: '主教' },
          { id: 312, name: '箭神' },
          { id: 412, name: '夜使者' },
        ],
        next_cursor: null,
      }),
    ),
    http.get(url, () => list()),
    http.post(url, async ({ request }) => create((await request.json()) as never, key(request))),
    http.patch(url + '/:id', async ({ request, params }) =>
      update(String(params.id), (await request.json()) as Update, key(request)),
    ),
    http.delete(url + '/:id', ({ request, params }) => remove(String(params.id), key(request))),
    http.post(base + '/me/identities/discord', async ({ request }) =>
      link((await request.json()) as never, key(request)),
    ),
    http.delete(base + '/me/identities/discord', ({ request }) => unlink(key(request))),
    http.put(base + '/me/pin', async ({ request }) => pin((await request.json()) as never)),
    http.patch(base + '/me/session', async ({ request }) => {
      const body = (await request.json()) as components['schemas']['IdentityUpdateSessionRequest'];
      return change(body.current_character_id, key(request));
    }),
  );
  return { state, signedOut, change, update, remove, create, list, pin, link, unlink };
}

/** 429 回應，帶可重試的秒數。 */
export function limited(code: ErrorCode = 'REQUEST_RATE_LIMITED', seconds = 30) {
  const response = problem(429, code);
  response.headers.set('Retry-After', String(seconds));
  return response;
}
