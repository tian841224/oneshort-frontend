import type { components } from '../../contract/openapi.gen';
import { api } from '../../shared/api';
import type { LobbyFilters } from './rules';

// 房間有變動時會重讀已載入的每一頁。一頁取契約允許的上限，減少請求次數，避免用完每分鐘的讀取額度。
const PAGE_SIZE = 100;

type Schemas = components['schemas'];

export async function getParties(
  filters: LobbyFilters,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/parties', {
    signal,
    params: { query: { ...filters, limit: PAGE_SIZE, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('房間列表缺少回應內容');
  return data;
}

export async function getParty(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/parties/{partyId}', { signal, params: { path: { partyId } } });
  if (!data) throw new Error('房間詳情缺少回應內容');
  // 隊長與管理者會收到密碼明文。畫面用不到，不讓它進查詢快取。
  const party: Omit<typeof data, 'password'> & { password?: unknown } = { ...data };
  delete party.password;
  return party;
}

/** 回應含密碼明文，只取房間編號。 */
export async function createParty(body: Schemas['PartyCreatePartyRequest'], key: string) {
  const { data } = await api.POST('/parties', {
    params: { header: { 'Idempotency-Key': key } },
    body,
  });
  if (!data) throw new Error('建立房間缺少回應內容');
  return data.id;
}

export async function closeParty(partyId: string, key: string) {
  await api.DELETE('/parties/{partyId}', { params: writeTo(partyId, key) });
}

/** 本人在這間房的待審申請。 */
export async function getPendingApplications(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/me/applications', {
    signal,
    params: { query: { party_id: partyId, limit: PAGE_SIZE } },
  });
  if (!data) throw new Error('申請列表缺少回應內容');
  return data.items.filter(({ status }) => status === 'PENDING');
}

function writeTo(partyId: string, key: string) {
  return { path: { partyId }, header: { 'Idempotency-Key': key } };
}

export async function visitParty(partyId: string, body: Schemas['PartyVisitRequest'], key: string) {
  await api.PUT('/parties/{partyId}/visitors/me', { params: writeTo(partyId, key), body });
}

export async function leaveVisit(partyId: string, key: string) {
  await api.DELETE('/parties/{partyId}/visitors/me', { params: writeTo(partyId, key) });
}

export async function joinParty(partyId: string, body: Schemas['PartyJoinRequest'], key: string) {
  await api.POST('/parties/{partyId}/members', { params: writeTo(partyId, key), body });
}

export async function applyToParty(
  partyId: string,
  body: Schemas['PartyApplyRequest'],
  key: string,
) {
  await api.POST('/parties/{partyId}/applications', { params: writeTo(partyId, key), body });
}

/** 沒有指定角色時，本人在隊的所有角色都離隊，隊長除外。 */
export async function leaveParty(partyId: string, characterId: string | undefined, key: string) {
  await api.DELETE('/parties/{partyId}/members/me', {
    params: {
      ...writeTo(partyId, key),
      query: characterId ? { character_id: characterId } : { all: true },
    },
  });
}

export async function quickJoin(filters: LobbyFilters, key: string) {
  const { data } = await api.POST('/parties/quick-join', {
    params: { header: { 'Idempotency-Key': key } },
    body: filters,
  });
  if (!data) throw new Error('快速加入缺少回應內容');
  return data;
}
