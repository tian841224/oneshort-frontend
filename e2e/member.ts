import { type APIRequestContext, expect } from '@playwright/test';
import { localConnection } from '../scripts/local-https';
import type { components } from '../src/contract/openapi.gen';

type Me = components['schemas']['IdentityMeResponse'];
type CreateCharacter = components['schemas']['IdentityCreateCharacterRequest'];
type UpdateCharacter = components['schemas']['IdentityUpdateCharacterRequest'];
type UpdateSession = components['schemas']['IdentityUpdateSessionRequest'];

const { frontend, backend } = localConnection(process.env);
const api = backend + '/api/v3';

/** 以測試專用的路由取得會員身分，不占用建立訪客的 IP 額度。 */
export async function signIn({ request }: { request: APIRequestContext }) {
  const response = await request.post(backend + '/api/v3/dev/sessions', {
    headers: { origin: frontend },
    data: { account_name: crypto.randomUUID().slice(0, 8).toUpperCase(), name: '星野凜' },
  });
  expect(response.status()).toBe(200);
}

/** 目前角色的代碼。 */
export async function currentCode(request: APIRequestContext) {
  const { character } = (await (await request.get(api + '/me')).json()) as Me;
  return character?.player_code ?? '';
}

/** 修改目前角色的名稱，和在其他裝置修改相同。 */
export async function rename(request: APIRequestContext, name: string) {
  const { character } = (await (await request.get(api + '/me')).json()) as Me;
  const renamed = await request.patch(api + '/me/characters/' + (character?.id ?? ''), {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { name } satisfies UpdateCharacter,
  });
  expect(renamed.ok(), await renamed.text()).toBe(true);
}

/** 新增角色並切換過去。頁面不知道，和在其他分頁切換相同。 */
export async function switchToNew(request: APIRequestContext, name: string) {
  const headers = { origin: frontend, 'idempotency-key': crypto.randomUUID() };
  const player_code = crypto.randomUUID().slice(0, 8);
  const created = await request.post(api + '/me/characters', {
    headers,
    data: { name, job_class_id: 0, level: 120, player_code } satisfies CreateCharacter,
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const switched = await request.patch(api + '/me/session', {
    headers: { origin: frontend },
    data: { current_character_id: id } satisfies UpdateSession,
  });
  expect(switched.ok(), await switched.text()).toBe(true);
}
