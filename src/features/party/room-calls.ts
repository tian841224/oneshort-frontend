import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { ApiError, type ErrorCode, restartQueries } from '../../shared/api';
import { type Account, loseRooms, partyKeys, type Right, roomsOf } from './access';
import { roomApi } from './api';
import { readWithLimit } from './read-limit';

type Api = typeof roomApi;
export type RoomOperation = keyof Api;
export type RoomArguments<Operation extends RoomOperation> = Parameters<Api[Operation]>;
type Result<Operation extends RoomOperation> = Awaited<ReturnType<Api[Operation]>>;

/** 這些拒絕說明的是操作的對象或加入的條件，本人原有的資格沒有變動。 */
const unrelated = new Set<ErrorCode>([
  'IDENTITY_CHARACTER_NOT_FOUND',
  'PARTY_APPLICATION_NOT_FOUND',
  'PARTY_GUEST_NOT_ALLOWED',
  'PARTY_IDLE_ACTION_EXPIRED',
  'PARTY_KICK_LIMIT_REACHED',
  'PARTY_MEMBER_NOT_FOUND',
  'PARTY_PASSWORD_INCORRECT',
  'PARTY_SLOT_NOT_FOUND',
  'PARTY_UNLINKED_NOT_ALLOWED',
]);

/** 這些拒絕說明的是登入或帳號狀態，與房間資格無關，交給身分流程處理。 */
const identity = new Set<ErrorCode>([
  'ACCESS_SESSION_REQUIRED',
  'ACCESS_MEMBER_REQUIRED',
  'IDENTITY_ACCOUNT_BANNED',
]);

/** 只有房間的管理者能執行，被拒就是失去管理權。 */
const managing = new Set<RoomOperation>([
  'partyUpdateParty',
  'partyReplaceParty',
  'partyCloseParty',
  'partyUpdateSlot',
  'partyListApplications',
  'partyReviewApplication',
  'partyKickMember',
]);

/** 後端重放這些操作的結果前會先核對目前的管理權，重放的拒絕屬於前一次送出。 */
const reauthorized = new Set<RoomOperation>([
  'partyUpdateParty',
  'partyReplaceParty',
  'partyUpdateSlot',
]);

export function isManaging(operation: RoomOperation) {
  return managing.has(operation);
}

/** 操作成功後本人失去的資格。離隊後可能還有其他角色在隊，由接著的重讀恢復。 */
function lostBySuccess(operation: RoomOperation): Right | undefined {
  switch (operation) {
    case 'partyApply':
    case 'partyLeaveVisit':
      return 'visit';
    case 'partyLeaveParty':
      return 'member';
    case 'partyCloseParty':
      return 'open';
    default:
      return undefined;
  }
}

/** 後端拒絕代表失去的資格。分不出來時當成已經失去，由接著的重讀確認。 */
function lostByRefusal(operation: RoomOperation, error: unknown): Right | undefined {
  if (!(error instanceof ApiError) || ![401, 403, 404].includes(error.status)) return undefined;
  const { code } = error;
  if (error.replayed && reauthorized.has(operation)) return undefined;
  if (code && identity.has(code)) return undefined;
  if (operation === 'messagingListPartyMessages') return 'chat';
  if (operation === 'partyGetParty') return 'room';
  // 角色早已不在隊，和離隊成功相同。
  if (operation === 'partyLeaveParty' && code === 'PARTY_MEMBER_NOT_FOUND') return 'member';
  if (code && unrelated.has(code)) return undefined;
  if (code === 'PARTY_PASSWORD_REQUIRED') return 'rights';
  if (code === 'ACCESS_FORBIDDEN') {
    // 快速隊伍的一般隊員不能確認閒置，仍然在隊。
    if (operation === 'partyConfirmLiveness') return undefined;
    return managing.has(operation) ? 'manage' : 'rights';
  }
  return 'room';
}

/**
 * 寫入後重讀房間、申請和清單。leaving 時畫面會回到大廳，房間留到下次進入才讀。
 * 畫面沒有顯示這間房時不必等重讀完成。
 */
async function reread(client: QueryClient, account: Account, partyId: string, leaving: boolean) {
  void client.invalidateQueries({ queryKey: partyKeys.lists() });
  void restartQueries(client, { queryKey: partyKeys.mine() });
  const queryKey = [...partyKeys.detail(partyId), account];
  const reading = Promise.all([
    client.invalidateQueries({ queryKey, refetchType: leaving ? 'none' : 'all' }),
    client.invalidateQueries({ queryKey: partyKeys.applications(partyId) }),
  ]);
  if (client.getQueryCache().find({ queryKey, exact: true })?.isActive()) await reading;
}

interface Call<Value> {
  /** 讀取所屬的查詢。遭拒時保留它的錯誤，不再送出同一個讀取。寫入時沒有。 */
  queryKey?: QueryKey;
  /** 送出時套用讀取期限、身分核對或冪等鍵。 */
  through?: (send: () => Promise<Value>) => Promise<Value>;
  /** 成功後、重讀之前呼叫。 */
  onSent?: () => void;
}

/**
 * 帶房間編號的 API 一律從這裡送出。回覆代表失去資格時，同時收起內容、作廢較早的讀取並重讀。
 * 寫入成功時等房間重讀完才結束，接著顯示的就是最新內容。失敗時立即回報，重讀在背景進行。
 */
export async function callRoom<Operation extends RoomOperation>(
  client: QueryClient,
  account: Account,
  operation: Operation,
  args: RoomArguments<Operation>,
  { queryKey, through = (send) => send(), onSent }: Call<Result<Operation>> = {},
): Promise<Result<Operation>> {
  const [partyId] = args;
  const send = roomApi[operation] as (...sent: unknown[]) => Promise<Result<Operation>>;
  function lose(right: Right | undefined, error?: ApiError) {
    if (!right) return;
    const source = queryKey && client.getQueryCache().find({ queryKey, exact: true });
    const scope = roomsOf((id) => id === partyId);
    loseRooms(client, account, right, scope, { source, error, reread: !!queryKey });
  }
  let result;
  try {
    result = await through(() => send(...args));
  } catch (error) {
    lose(lostByRefusal(operation, error), error as ApiError);
    if (!queryKey) void reread(client, account, partyId, false);
    throw error;
  }
  if (queryKey) return result;
  lose(lostBySuccess(operation));
  onSent?.();
  await reread(
    client,
    account,
    partyId,
    operation === 'partyLeaveVisit' || operation === 'partyCloseParty',
  );
  return result;
}

/** 隊聊歷史。查詢由隊聊保存，資格和讀取期限依房間的規則處理。 */
export function readPartyMessages(
  client: QueryClient,
  { id, account }: { id: string; account: string },
  queryKey: QueryKey,
  signal: AbortSignal,
) {
  return callRoom(client, account, 'messagingListPartyMessages', [id, signal], {
    queryKey,
    through: (send) => readWithLimit(client, queryKey, signal, send),
  });
}
