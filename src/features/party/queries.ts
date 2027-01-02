import {
  CancelledError,
  type QueryFunctionContext,
  type QueryKey,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ApiError,
  canRead,
  errorMessage,
  isSessionEventPending,
  readCurrent,
  readCurrentItems,
  rememberLimit,
  restartQueries,
  useIntentKey,
  usePages,
  useRetryAt,
  useRetrySeconds,
  useSecretMutation,
} from '../../shared/api';
import {
  pendingIdentityRead,
  useAccountWrite,
  useConfirmAccount,
  useConfirmMember,
  type useMe,
  useReadMeState,
} from '../identity';
import {
  acceptParty,
  freelyVisible,
  type JoinedRoom,
  partyKeys,
  removeApplication,
  roomsVersion,
  watchPartyEntry,
} from './access';
import { createParty, getMyRooms, getNotifications, getParties, quickJoin } from './api';
import { entryCopy } from './copy';
import { latestWarnings } from './idle';
import { readWithLimit } from './read-limit';
import type { Party } from './room';
import { callRoom, isManaging, type RoomArguments, type RoomOperation } from './room-calls';
import type { LobbyFilters } from './rules';

/** 進房前剛讀過的詳情，進入房間頁時不必馬上再讀一次。 */
export const JUST_READ_MS = 5000;

// 只有從站內進房、剛核對過的那次查詢可以交給房間頁。清除、更新或撤權都會換掉查詢狀態。
export const enteringParty = new WeakSet<object>();

export { partyKeys };

/**
 * 距離一般操作與密碼送出可以再送出的秒數。後端對密碼錯誤另有較長的限制，因此兩者分開；
 * 送出密碼同時受兩個期限限制。
 */
export function usePartyLimits() {
  const seconds = useRetrySeconds(useRetryAt(partyKeys.writeRetryAt()));
  const password = useRetrySeconds(useRetryAt(partyKeys.passwordRetryAt()));
  return { seconds, passwordSeconds: Math.max(seconds, password) };
}

export function useParties(filters: LobbyFilters) {
  return usePages(partyKeys.list(filters), (cursor, signal) => getParties(filters, cursor, signal));
}

export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.code === 'PARTY_NOT_FOUND';
}

/** 未登入時為 null，身分未知時為 undefined。 */
export function accountOf(me: ReturnType<typeof useMe>['data']) {
  return me === null ? null : me?.account.id;
}

/**
 * 讀取內容因人而異的資料。重試或等待回應期間可能換人，這時的結果屬於別人，
 * 不論成功或失敗都丟棄，不記到原本的帳號。
 */
export function useReadAs() {
  const client = useQueryClient();
  const readMe = useReadMeState();
  const confirm = useConfirmAccount();
  return async <T>(
    account: string | null | undefined,
    resource: QueryKey,
    signal: AbortSignal,
    read: () => Promise<T>,
  ) => {
    async function confirmAccount() {
      if (account) return confirm(account);
      // 分頁可能沒收到換人通知，回到前景時才和身分一起重讀。
      await pendingIdentityRead(client);
      // 收到換人通知到重設身分之間，快取仍是前一個帳號。
      if (isSessionEventPending() || accountOf(readMe().data) !== account)
        throw new Error('讀取期間身分已變動');
    }
    await confirmAccount();
    signal.throwIfAborted();
    return readWithLimit(
      client,
      [...resource, account === undefined ? 'unknown' : account],
      signal,
      read,
      confirmAccount,
    );
  };
}

/**
 * 內容因人而異，依帳號分開保存，換人後不會看到前一個人的資格。account 未登入時為 null；
 * undefined 代表身分未知，這時讀到的內容屬於 Cookie 的帳號，身分確認後不能沿用。
 */
export function usePartyOptions() {
  const readAs = useReadAs();
  const confirm = useConfirmMember();
  return (partyId: string, account: string | null | undefined) => {
    const owner = account === undefined ? 'unknown' : account;
    return {
      queryKey: [...partyKeys.detail(partyId), owner],
      ...(account === undefined && { gcTime: 0 }),
      queryFn: async ({ client, queryKey, signal }: QueryFunctionContext) => {
        let rooms = 0;
        const party = await readCurrent(client, queryKey, async () => {
          rooms = roomsVersion(client, owner);
          const room = await callRoom(client, owner, 'partyGetParty', [partyId, signal], {
            queryKey,
            through: (send) => readAs(account, partyKeys.detail(partyId), signal, send),
          });
          if (account === undefined && !freelyVisible(room))
            throw new Error('尚未確認房間讀取身分');
          if (room.scope === 'GUILD') {
            if (!account) throw new Error('尚未確認會員身分');
            await confirm(account);
          }
          return room;
        });
        signal.throwIfAborted();
        acceptParty(client, owner, party, rooms);
        return party;
      },
    };
  };
}

/** 仍然有效的閒置提醒與它的房間，順序同 latestWarnings。未登入時 account 為 undefined，沒有提醒。 */
export function useIdleWarnings(account: string | undefined) {
  const readAs = useReadAs();
  const partyOptions = usePartyOptions();
  const { data: warnings = [] } = useQuery({
    queryKey: [...partyKeys.idleWarnings(), account ?? null],
    queryFn: ({ signal }) =>
      readAs(account, partyKeys.idleWarnings(), signal, async () =>
        latestWarnings(await getNotifications(signal)),
      ),
    enabled: (query) => account !== undefined && canRead(query),
  });
  const rooms = useQueries({
    queries: warnings.map(({ partyId }) => ({
      ...partyOptions(partyId, account),
      staleTime: JUST_READ_MS,
      enabled: canRead,
    })),
  });
  return warnings.flatMap((warning, index) => {
    const { data: party, error } = rooms[index] ?? {};
    // 看不到房間時仍保留先前的內容。
    return party?.status === 'HIDDEN' && party.hidden_reason === 'IDLE' && !isNotFound(error)
      ? [{ ...warning, party }]
      : [];
  });
}

/** 操作前重讀房間，只接受這次實際完成的讀取。 */
export function useReadParty() {
  const client = useQueryClient();
  const partyOptions = usePartyOptions();
  return async (partyId: string, account: string): Promise<Party> => {
    const options = partyOptions(partyId, account);
    const received = () => client.getQueryState(options.queryKey)?.dataUpdateCount ?? 0;
    for (;;) {
      const before = received();
      try {
        const party = await client.query(options);
        if (received() > before) return party;
      } catch (error) {
        if (!(error instanceof CancelledError)) throw error;
      }
      // 其他重讀取消了這一次，查詢會給回先前的內容。等取代它的那一次。
    }
  };
}

/**
 * 帳號在隊的房間，包含最近關閉的。未登入時 account 為 undefined，不讀取。
 * 重新確認身分期間 confirmed 為 false，保留上次的結果但不讀取。
 */
export function useMyRooms(
  account: string | undefined,
  {
    confirmed = true,
    select,
  }: { confirmed?: boolean; select?: (rooms: JoinedRoom[]) => JoinedRoom[] } = {},
) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.myRooms(), account ?? null],
    queryFn: ({ client, queryKey, signal }) =>
      readCurrentItems<JoinedRoom>(client, queryKey, () =>
        readAs(account, partyKeys.myRooms(), signal, () => getMyRooms(signal)),
      ),
    enabled: (query) => account !== undefined && confirmed && canRead(query),
    ...(select && { select }),
  });
}

/** 重讀大廳的列表，以及帳號自己的房間、申請與紀錄。 */
export function useRefreshLists() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: partyKeys.lists() });
    void restartQueries(client, { queryKey: partyKeys.mine() });
  };
}

export interface Password {
  value: string;
  /** 每次修改內容就換新，同一組密碼重送時才沿用冪等鍵。 */
  id: string;
}

/**
 * 還沒送出就停止，沒有後端的結果可以說明。message 是要顯示的原因。
 * recoverable 代表資格沒有改變，視窗留著讓使用者查看名單或再試一次。
 */
export class NotSent extends Error {
  constructor(
    message = entryCopy.notSent,
    readonly recoverable = false,
  ) {
    super(message);
  }
}

export interface Target {
  partyId: string;
  account: string;
  live?: () => boolean;
  /** 即將送出時呼叫。之後不能再作廢，照後端的結果處理。 */
  onSend?: () => void;
}
interface Entrant {
  characterId: string;
  password?: Password | undefined;
}

function entrant({ characterId, password }: Entrant) {
  return { character_id: characterId, ...(password && { password: password.value }) };
}

interface Options {
  /** 移除分身與本人離隊共用 API，只有從管理視窗移除時才要求保留管理資格。 */
  removing?: true;
  /** 送出密碼時，失敗次數的限制和其他操作分開。 */
  password?: Password | undefined;
  /** 送出前的核對，不能送出時丟出 NotSent。 */
  check?: () => Promise<void>;
  onSent?: () => void;
}

/** 進房、入席、離隊、申請的送出與審核，以及房間設定與席位的修改。回覆的處理見 callRoom。 */
export function usePartyWrites() {
  const client = useQueryClient();
  const confirm = useConfirmAccount();
  const verified = useAccountWrite();
  const keyed = useIntentKey();
  // 驗證公會房的密碼前都會先試一次進房，共用同一份紀錄時重送會換成新的鍵。
  const keyedCheck = useIntentKey();
  const mutate = useSecretMutation((send: () => Promise<unknown>) => send());

  /** intent 分辨是不是同一個操作，見 useIntentKey。密碼只留在 args 裡。 */
  async function write<Operation extends RoomOperation>(
    { partyId, account, live, onSend }: Target,
    operation: Operation,
    intent: (string | undefined)[],
    args: (key: string) => RoomArguments<Operation>,
    { password, check, removing, ...call }: Options = {},
  ) {
    // 等待核對期間可能撤權。只保護尚未送出的操作，已送出的結果仍依原流程處理。
    const pending = new AbortController();
    const stop = watchPartyEntry(
      client,
      account,
      partyId,
      () => {
        pending.abort(new NotSent());
      },
      removing ?? isManaging(operation),
      operation === 'partyLeaveVisit',
    );
    async function prepare() {
      try {
        await check?.();
      } catch (error) {
        if (error instanceof NotSent) throw error;
        // 收起房間會中斷核對，這時說明失去資格，不說明讀取失敗。
        pending.signal.throwIfAborted();
        throw new NotSent(errorMessage(error), true);
      }
    }
    function send() {
      if (live?.() === false) pending.abort(new NotSent());
      pending.signal.throwIfAborted();
      stop();
      onSend?.();
      const once = operation === 'partyVerifyPassword' ? keyedCheck : keyed;
      return once([account, partyId, operation, ...intent].join(), (key) =>
        callRoom(client, account, operation, args(key), call),
      );
    }
    try {
      return (await mutate(async () => {
        if (operation === 'partyCloseParty' || operation === 'partyLeaveVisit')
          return verified(account, send);
        await prepare();
        await confirm(account);
        return send();
      })) as Awaited<ReturnType<typeof callRoom<Operation>>>;
    } catch (error) {
      const limit = password ? partyKeys.passwordRetryAt() : partyKeys.writeRetryAt();
      rememberLimit(client, limit, error);
      throw error;
    } finally {
      stop();
    }
  }

  return {
    visit: (target: Target, visitor: Entrant) =>
      write(
        target,
        'partyEnterQuickParty',
        [visitor.characterId, visitor.password?.id],
        (key) => [target.partyId, entrant(visitor), key],
        visitor,
      ),
    verify: (target: Target, password: Password) =>
      write(
        target,
        'partyVerifyPassword',
        [password.id],
        (key) => [target.partyId, { password: password.value }, key],
        { password },
      ),
    /** 離開看房，成功後畫面會回到大廳。 */
    exit: (target: Target) => write(target, 'partyLeaveVisit', [], (key) => [target.partyId, key]),
    join: (target: Target, slotId: string, member: Entrant) =>
      write(
        target,
        'partyJoinParty',
        [slotId, member.characterId, member.password?.id],
        (key) => [target.partyId, { ...entrant(member), slot_id: slotId }, key],
        member,
      ),
    apply: (target: Target, slotId: string, applicant: Entrant) =>
      write(
        target,
        'partyApply',
        [slotId, applicant.characterId, applicant.password?.id],
        (key) => [target.partyId, { ...entrant(applicant), preferred_slot_id: slotId }, key],
        applicant,
      ),
    /** 沒有指定角色時，讓本人的所有角色離隊。 */
    leave: (target: Target, characterId: string | undefined) =>
      write(target, 'partyLeaveParty', [characterId], (key) => [target.partyId, characterId, key]),
    remove: (target: Target, characterId: string) =>
      write(target, 'partyLeaveParty', [characterId], (key) => [target.partyId, characterId, key], {
        removing: true,
      }),
    confirm: (target: Target) =>
      write(target, 'partyConfirmLiveness', [], (key) => [target.partyId, key]),
    kick: (target: Target, memberId: string) =>
      write(target, 'partyKickMember', [memberId], (key) => [target.partyId, memberId, key]),
    withdraw: (target: Target, applicationId: string) =>
      write(
        target,
        'partyCancelApplication',
        [applicationId],
        (key) => [target.partyId, applicationId, key],
        {
          onSent: () => {
            removeApplication(client, target.account, applicationId);
          },
        },
      ),
    review: (target: Target, applicationId: string, action: 'accept' | 'reject') =>
      write(target, 'partyReviewApplication', [applicationId, action], (key) => [
        target.partyId,
        applicationId,
        action,
        key,
      ]),
    close: (target: Target) => write(target, 'partyCloseParty', [], (key) => [target.partyId, key]),
    /** password 是新的房間密碼，不出現在 changes。 */
    update: (
      target: Target,
      changes: Omit<RoomArguments<'partyUpdateParty'>[1], 'password'>,
      password: Password | undefined,
    ) =>
      write(target, 'partyUpdateParty', [JSON.stringify(changes), password?.id], (key) => [
        target.partyId,
        { ...changes, ...(password && { password: password.value }) },
        key,
      ]),
    replaceSlots: (target: Target, body: RoomArguments<'partyReplaceParty'>[1]) =>
      write(target, 'partyReplaceParty', [JSON.stringify(body)], (key) => [
        target.partyId,
        body,
        key,
      ]),
    updateSlot: (
      target: Target,
      slotId: string,
      changes: RoomArguments<'partyUpdateSlot'>[2],
      check?: () => Promise<void>,
    ) =>
      write(
        target,
        'partyUpdateSlot',
        [slotId, JSON.stringify(changes)],
        (key) => [target.partyId, slotId, changes, key],
        check && { check },
      ),
  };
}

interface QuickJoin {
  account: string;
  kind: NonNullable<ReturnType<typeof useMe>['data']>['account']['kind'];
  character: string | undefined;
  live: () => boolean;
  filters: LobbyFilters;
}

export function useQuickJoin() {
  const client = useQueryClient();
  const keyed = useIntentKey();
  const verified = useAccountWrite();
  const readMe = useReadMeState();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ account, kind, character, live, filters }: QuickJoin) =>
      verified(account, () => {
        if (!live()) throw new NotSent();
        const { data, ready } = readMe();
        if (!ready || data?.account.kind !== kind) throw new NotSent(entryCopy.accountChanged);
        if (data.character?.id !== character) throw new NotSent(entryCopy.characterChanged);
        return keyed(JSON.stringify([account, filters]), (key) => quickJoin(filters, key));
      }),
    onError: (error) => {
      rememberLimit(client, partyKeys.writeRetryAt(), error);
    },
    // 由後端挑選房間，沒收到結果時也不知道是哪一間，因此所有房間都要重讀。
    onSettled: () => {
      void client.invalidateQueries({ queryKey: partyKeys.all() });
      void restartQueries(client, { queryKey: partyKeys.mine() });
    },
  });
}

/** 建立房間並回傳編號。沒收到結果時列表也要重讀，房間可能已經建立。 */
export function useCreateParty() {
  const client = useQueryClient();
  const refreshLists = useRefreshLists();
  const keyed = useIntentKey();
  const send = useSecretMutation(
    ({ body, password }: { body: Parameters<typeof createParty>[0]; password?: Password }) =>
      // 密碼不參與比對，以 password.id 分辨是否改過。
      keyed(JSON.stringify([body, password?.id]), (key) =>
        createParty({ ...body, ...(password && { password: password.value }) }, key),
      ),
  );
  return async (...room: Parameters<typeof send>) => {
    try {
      return await send(...room);
    } catch (error) {
      rememberLimit(client, partyKeys.writeRetryAt(), error);
      throw error;
    } finally {
      refreshLists();
    }
  };
}
