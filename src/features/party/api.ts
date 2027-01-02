import type { components } from '../../contract/openapi.gen';
import { api, ApiError, NetworkError } from '../../shared/api';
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

/** 帳號在隊的房間，包含 72 小時內關閉的。同時在隊的房間很少，只讀第一頁。 */
export async function getMyRooms(signal: AbortSignal) {
  const { data } = await api.GET('/parties', {
    signal,
    params: { query: { mine: true, limit: PAGE_SIZE } },
  });
  if (!data) throw new Error('在隊的房間缺少回應內容');
  return data.items;
}

async function getParty(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/parties/{partyId}', { signal, params: { path: { partyId } } });
  if (!data) throw new Error('房間詳情缺少回應內容');
  // 隊長與管理者會收到密碼明文。畫面用不到，不讓它進查詢快取。
  const party: Omit<typeof data, 'password'> & { password?: unknown } = { ...data };
  delete party.password;
  return party;
}

/**
 * 收到成功的標頭後才讀取內容。內容中斷、不完整或缺少編號時，寫入可能已經生效，
 * 視為沒收到結果，再送一次才會沿用原鍵。讀取失敗的錯誤種類依瀏覽器而異，
 * 因此只有後端回覆的錯誤算有結果。
 */
async function written<T>(send: () => Promise<T | undefined>) {
  try {
    const result = await send();
    if (result) return result;
  } catch (error) {
    if (error instanceof ApiError || error instanceof NetworkError) throw error;
    throw new NetworkError(error);
  }
  throw new NetworkError(new Error('成功的回應缺少編號'));
}

/** 回應含密碼明文，只取房間編號。 */
export function createParty(body: Schemas['PartyCreatePartyRequest'], key: string) {
  return written(async () => {
    const { data } = await api.POST('/parties', {
      params: { header: { 'Idempotency-Key': key } },
      body,
    });
    return data?.id;
  });
}

async function closeParty(partyId: string, key: string) {
  await api.DELETE('/parties/{partyId}', { params: writeTo(partyId, key) });
}

/**
 * 房間設定與席位的修改成功後，一律以重讀的詳情更新畫面，不使用回應。
 * 標頭已經說明結果，所以不讀內容，傳到一半斷線也不會當成失敗。
 */
const withoutBody = { parseAs: 'stream' } as const;

async function updateParty(partyId: string, body: Schemas['PartyUpdatePartyRequest'], key: string) {
  await api.PATCH('/parties/{partyId}', { ...withoutBody, params: writeTo(partyId, key), body });
}

/** 一次儲存所有席位。名單在編輯期間變動過就整筆失敗。 */
async function replaceSlots(
  partyId: string,
  body: Schemas['PartyReplacePartyRequest'],
  key: string,
) {
  await api.PUT('/parties/{partyId}', { ...withoutBody, params: writeTo(partyId, key), body });
}

async function updateSlot(
  partyId: string,
  slotId: string,
  body: Schemas['PartySlotEditRequest'],
  key: string,
) {
  await api.PATCH('/parties/{partyId}/slots/{slotId}', {
    ...withoutBody,
    params: { path: { partyId, slotId }, header: { 'Idempotency-Key': key } },
    body,
  });
}

/** 本人的個人通知，新的在前。一次最多取一頁，只用來找最近的閒置提醒。 */
export async function getNotifications(signal: AbortSignal) {
  const { data } = await api.GET('/me/notifications', {
    signal,
    params: { query: { limit: PAGE_SIZE } },
  });
  if (!data) throw new Error('通知列表缺少回應內容');
  return data.items;
}

/** 確認仍在隊伍中，因閒置而隱藏的房間會恢復公開。 */
async function confirmLiveness(partyId: string, key: string) {
  await api.POST('/parties/{partyId}/liveness', { params: writeTo(partyId, key) });
}

/** 本人的待審申請，新的在前。沒有指定房間時包含所有房間，一次最多取一頁。 */
export async function getPendingApplications(partyId: string | undefined, signal: AbortSignal) {
  const { data } = await api.GET('/me/applications', {
    signal,
    params: { query: { ...(partyId && { party_id: partyId }), limit: PAGE_SIZE } },
  });
  if (!data) throw new Error('申請列表缺少回應內容');
  return data.items.filter(({ status }) => status === 'PENDING');
}

/** 本人最近參與的房間，新加入的在前。 */
export async function getHistory(cursor: string | undefined, signal: AbortSignal) {
  const { data } = await api.GET('/me/party-history', {
    signal,
    params: { query: { limit: PAGE_SIZE, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('參與紀錄缺少回應內容');
  return data;
}

/** 管理者要審核的申請，先送出的在前。一次最多取一頁，處理後重讀會補上後面的。 */
async function getApplicationQueue(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/parties/{partyId}/applications', {
    signal,
    params: { path: { partyId }, query: { limit: PAGE_SIZE } },
  });
  if (!data) throw new Error('待審申請缺少回應內容');
  return data.items;
}

function writeTo(partyId: string, key: string) {
  return { path: { partyId }, header: { 'Idempotency-Key': key } };
}

function writeToApplication(partyId: string, applicationId: string, key: string) {
  return { path: { partyId, applicationId }, header: { 'Idempotency-Key': key } };
}

async function visitParty(partyId: string, body: Schemas['PartyVisitRequest'], key: string) {
  await api.PUT('/parties/{partyId}/visitors/me', { params: writeTo(partyId, key), body });
}

/** 公會房沒有看房身分，密碼另外驗證。通過後 24 小時內可以查看與直接入席。 */
async function verifyPassword(
  partyId: string,
  body: Schemas['PartyVerifyPasswordRequest'],
  key: string,
) {
  await api.POST('/parties/{partyId}/password-checks', { params: writeTo(partyId, key), body });
}

async function leaveVisit(partyId: string, key: string) {
  await api.DELETE('/parties/{partyId}/visitors/me', { params: writeTo(partyId, key) });
}

async function joinParty(partyId: string, body: Schemas['PartyJoinRequest'], key: string) {
  await api.POST('/parties/{partyId}/members', { params: writeTo(partyId, key), body });
}

/** 送出成功不代表待審，已有角色在其他即時隊伍時會直接取消，要看回傳的狀態。 */
async function applyToParty(partyId: string, body: Schemas['PartyApplyRequest'], key: string) {
  const { data } = await api.POST('/parties/{partyId}/applications', {
    params: writeTo(partyId, key),
    body,
  });
  if (!data) throw new Error('申請加入缺少回應內容');
  return data.status;
}

/** 接受時申請人可能已加入其他即時隊伍，這時回傳 CANCELLED，沒有入隊。 */
async function reviewApplication(
  partyId: string,
  applicationId: string,
  action: Schemas['PartyReviewAction'],
  key: string,
) {
  const { data } = await api.PATCH('/parties/{partyId}/applications/{applicationId}', {
    params: writeToApplication(partyId, applicationId, key),
    body: { action },
  });
  if (!data) throw new Error('審核申請缺少回應內容');
  return data.status;
}

async function withdrawApplication(partyId: string, applicationId: string, key: string) {
  await api.DELETE('/parties/{partyId}/applications/{applicationId}', {
    params: writeToApplication(partyId, applicationId, key),
  });
}

/** 踢出其他帳號的隊員。以成員而不是席位指定，不會誤踢之後才坐上同一席的人。 */
async function kickMember(partyId: string, memberId: string, key: string) {
  await api.DELETE('/parties/{partyId}/members/{memberId}', {
    params: { path: { partyId, memberId }, header: { 'Idempotency-Key': key } },
  });
}

/** 沒有指定角色時，本人在隊的所有角色都離隊，隊長除外。 */
async function leaveParty(partyId: string, characterId: string | undefined, key: string) {
  await api.DELETE('/parties/{partyId}/members/me', {
    params: {
      ...writeTo(partyId, key),
      query: characterId ? { character_id: characterId } : { all: true },
    },
  });
}

/** 本人這次入隊後的隊聊訊息，最近 24 小時、最多 100 則，由舊到新。沒有資格時回 404。 */
async function getMessages(partyId: string, signal: AbortSignal) {
  const { data } = await api.GET('/parties/{partyId}/messages', {
    signal,
    params: { path: { partyId } },
  });
  if (!data) throw new Error('隊伍聊天紀錄缺少回應內容');
  return data.items;
}

/**
 * 帶房間編號的 API，鍵為契約的 operationId，第一個參數是房間編號。
 * 只由 room-calls.ts 送出，回覆才會一律判斷是否失去資格。
 */
export const roomApi = {
  partyGetParty: getParty,
  partyUpdateParty: updateParty,
  partyReplaceParty: replaceSlots,
  partyCloseParty: closeParty,
  partyUpdateSlot: updateSlot,
  partyListApplications: getApplicationQueue,
  partyApply: applyToParty,
  partyReviewApplication: reviewApplication,
  partyCancelApplication: withdrawApplication,
  partyJoinParty: joinParty,
  partyLeaveParty: leaveParty,
  partyKickMember: kickMember,
  partyEnterQuickParty: visitParty,
  partyVerifyPassword: verifyPassword,
  partyLeaveVisit: leaveVisit,
  partyConfirmLiveness: confirmLiveness,
  messagingListPartyMessages: getMessages,
};

export function quickJoin(filters: LobbyFilters, key: string) {
  return written(async () => {
    const { data } = await api.POST('/parties/quick-join', {
      params: { header: { 'Idempotency-Key': key } },
      body: filters,
    });
    return data?.party_id && data.slot_id ? data : undefined;
  });
}
