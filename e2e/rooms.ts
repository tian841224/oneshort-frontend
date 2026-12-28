import { type APIRequestContext, expect } from '@playwright/test';
import { localConnection } from '../scripts/local-https';
import type { components } from '../src/contract/openapi.gen';

type Schemas = components['schemas'];
type CreateParty = Schemas['PartyCreatePartyRequest'];

const { frontend, backend } = localConnection(process.env);
const api = backend + '/api/v3';

/** 案例中開的房間，由 closeRooms 關閉。 */
export const opened: [APIRequestContext, string][] = [];

export async function currentCharacter(request: APIRequestContext) {
  const me = (await (await request.get(api + '/me')).json()) as { character: { id: string } };
  return me.character.id;
}

/** 目前的會員開房。即時隊伍同時只能有一間，要開多間時以 scheduled_at 錯開。 */
export async function openRoom(
  { request }: { request: APIRequestContext },
  target: string,
  room: Partial<CreateParty>,
) {
  const response = await request.post(api + '/parties', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: {
      kind: 'STANDARD',
      scope: 'PUBLIC',
      type: 'BOSS',
      leader_character_id: await currentCharacter(request),
      target_custom_name: target,
      ...room,
    } satisfies CreateParty,
  });
  expect(response.status(), await response.text()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  opened.push([request, id]);
  return id;
}

/** 讓會員直接加入第 2 席。 */
export async function joinSecond(request: APIRequestContext, id: string) {
  const { slots } = (await (
    await request.get(api + '/parties/' + id)
  ).json()) as components['schemas']['PartyDetailResponse'];
  const joined = await request.post(api + '/parties/' + id + '/members', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { character_id: await currentCharacter(request), slot_id: slots[1]?.id ?? '' },
  });
  expect(joined.ok(), await joined.text()).toBe(true);
}

/** 會員以目前角色申請加入。 */
export async function apply({ request }: { request: APIRequestContext }, id: string) {
  const applied = await request.post(api + '/parties/' + id + '/applications', {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { character_id: await currentCharacter(request) } satisfies Schemas['PartyApplyRequest'],
  });
  expect(applied.status(), await applied.text()).toBe(201);
}

/** 隊長審核唯一一筆待審申請。 */
export async function review(
  { request }: { request: APIRequestContext },
  id: string,
  action: Schemas['PartyReviewAction'],
) {
  const applications = api + '/parties/' + id + '/applications';
  const { items } = (await (
    await request.get(applications)
  ).json()) as Schemas['PagePartyPendingApplicationResponse'];
  expect(items).toHaveLength(1);
  const reviewed = await request.patch(`${applications}/${items[0]?.id ?? ''}`, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: { action } satisfies Schemas['PartyReviewRequest'],
  });
  expect(reviewed.ok(), await reviewed.text()).toBe(true);
}

/** 隊長修改房間。 */
export async function update(
  { request }: { request: APIRequestContext },
  id: string,
  changes: Schemas['PartyUpdatePartyRequest'],
) {
  const updated = await request.patch(api + '/parties/' + id, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
    data: changes,
  });
  expect(updated.ok(), await updated.text()).toBe(true);
}

/** 隊長踢出第 2 席的隊員。 */
export async function kickSecond({ request }: { request: APIRequestContext }, id: string) {
  const { slots } = (await (
    await request.get(api + '/parties/' + id)
  ).json()) as components['schemas']['PartyDetailResponse'];
  const kicked = await request.delete(
    `${api}/parties/${id}/members/${slots[1]?.member?.member_id ?? ''}`,
    { headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() } },
  );
  expect(kicked.ok(), await kicked.text()).toBe(true);
}

export async function closeRoom(request: APIRequestContext, id: string) {
  await request.delete(api + '/parties/' + id, {
    headers: { origin: frontend, 'idempotency-key': crypto.randomUUID() },
  });
}

/** 在 afterEach 呼叫，關閉案例中開的房間。 */
export async function closeRooms() {
  await Promise.all(opened.splice(0).map((room) => closeRoom(...room)));
}
