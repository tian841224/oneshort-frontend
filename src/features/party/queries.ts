import {
  type QueryFunctionContext,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ApiError,
  canRead,
  isSessionEventPending,
  rememberLimit,
  restartQueries,
  useIntentKey,
  usePages,
  useRetryAt,
  useRetrySeconds,
  useSecretMutation,
} from '../../shared/api';
import { pendingIdentityRead, useMe, useReadMeState } from '../identity';
import {
  applyToParty,
  closeParty,
  confirmLiveness,
  createParty,
  getHistory,
  getMyRooms,
  getParties,
  getParty,
  getApplicationQueue,
  getNotifications,
  getPendingApplications,
  joinParty,
  kickMember,
  leaveParty,
  leaveVisit,
  quickJoin,
  replaceSlots,
  reviewApplication,
  updateParty,
  updateSlot,
  visitParty,
  withdrawApplication,
} from './api';
import { latestWarnings } from './idle';
import type { OwnApplication, Room } from './room';
import type { LobbyFilters } from './rules';

/** 進房前剛讀過的詳情，進入房間頁時不必馬上再讀一次。 */
const JUST_READ_MS = 5000;

export const partyKeys = {
  all: () => ['party'] as const,
  lists: () => ['party', 'list'] as const,
  list: (filters: LobbyFilters) => [...partyKeys.lists(), filters] as const,
  /** 帳號自己的房間、待審申請與參與紀錄。 */
  mine: () => ['party', 'mine'] as const,
  myRooms: () => [...partyKeys.mine(), 'rooms'] as const,
  myApplications: () => [...partyKeys.mine(), 'applications'] as const,
  myHistory: () => [...partyKeys.mine(), 'history'] as const,
  detail: (partyId: string) => ['party', 'detail', partyId] as const,
  /** 這間房的所有申請，包含本人送出的與 queue。 */
  applications: (partyId: string) => ['party', 'applications', partyId] as const,
  /** 管理者要審核的申請。 */
  queue: (partyId: string) => [...partyKeys.applications(partyId), 'queue'] as const,
  idleWarnings: () => ['party', 'idle-warnings'] as const,
  writeRetryAt: () => ['party', 'write-retry-at'] as const,
  passwordRetryAt: () => ['party', 'password-retry-at'] as const,
};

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

function isNotFound(error: unknown) {
  return error instanceof ApiError && error.code === 'PARTY_NOT_FOUND';
}

/** 未登入時為 null，身分未知時為 undefined。 */
function accountOf(me: ReturnType<typeof useMe>['data']) {
  return me === null ? null : me?.account.id;
}

/**
 * 讀取內容因人而異的資料。重試或等待回應期間可能換人，這時的結果屬於別人，
 * 不論成功或失敗都丟棄，不記到原本的帳號。
 */
export function useReadAs() {
  const client = useQueryClient();
  const readMe = useReadMeState();
  return async <T>(account: string | null | undefined, read: () => Promise<T>) => {
    async function confirmAccount() {
      // 分頁可能沒收到換人通知，回到前景時才和身分一起重讀。
      await pendingIdentityRead(client);
      // 收到換人通知到重設身分之間，快取仍是前一個帳號。
      if (isSessionEventPending() || accountOf(readMe().data) !== account)
        throw new Error('讀取期間身分已變動');
    }
    await confirmAccount();
    try {
      return await read();
    } finally {
      await confirmAccount();
    }
  };
}

/**
 * 內容因人而異，依帳號分開保存，換人後不會看到前一個人的資格。account 未登入時為 null；
 * undefined 代表身分未知，這時讀到的內容屬於 Cookie 的帳號，身分確認後不能沿用。
 */
function usePartyOptions() {
  const readAs = useReadAs();
  return (partyId: string, account: string | null | undefined) => ({
    queryKey: [...partyKeys.detail(partyId), account === undefined ? 'unknown' : account],
    ...(account === undefined && { gcTime: 0 }),
    queryFn: async ({ client, queryKey, signal }: QueryFunctionContext) => {
      try {
        return await readAs(account, () => getParty(partyId, signal));
      } catch (error) {
        // 查詢出錯時會保留先前的資料。失去資格後要清掉，之後換成其他錯誤時才不會再顯示。
        if (error instanceof ApiError && error.code === 'PARTY_PASSWORD_REQUIRED') {
          client.getQueryCache().find({ queryKey, exact: true })?.setState({ data: undefined });
        }
        throw error;
      }
    },
  });
}

export function useParty(partyId: string) {
  const { data: me, isPending } = useMe();
  const partyOptions = usePartyOptions();
  return useQuery({
    ...partyOptions(partyId, accountOf(me)),
    staleTime: JUST_READ_MS,
    enabled: (query) => !isPending && canRead(query),
  });
}

/** 仍然有效的閒置提醒與它的房間，順序同 latestWarnings。未登入時 account 為 undefined，沒有提醒。 */
export function useIdleWarnings(account: string | undefined) {
  const readAs = useReadAs();
  const partyOptions = usePartyOptions();
  const { data: warnings = [] } = useQuery({
    queryKey: [...partyKeys.idleWarnings(), account ?? null],
    queryFn: ({ signal }) =>
      readAs(account, async () => latestWarnings(await getNotifications(signal))),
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

/** 操作前重讀房間，不沿用快取。 */
export function useReadParty() {
  const client = useQueryClient();
  const partyOptions = usePartyOptions();
  return async (partyId: string, account: string) => {
    try {
      return await client.query(partyOptions(partyId, account));
    } catch (error) {
      rememberLimit(client, partyKeys.writeRetryAt(), error);
      throw error;
    }
  };
}

export function usePendingApplications(partyId: string, account: string | undefined) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.applications(partyId), account ?? null],
    queryFn: ({ signal }) => readAs(account, () => getPendingApplications(partyId, signal)),
    enabled: (query) => account !== undefined && canRead(query),
  });
}

/** 只有管理者能讀取，其他人的 account 傳 undefined。 */
export function useApplicationQueue(partyId: string, account: string | undefined) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.queue(partyId), account ?? null],
    queryFn: ({ signal }) => readAs(account, () => getApplicationQueue(partyId, signal)),
    enabled: (query) => account !== undefined && canRead(query),
  });
}

/**
 * 帳號在隊的房間，包含最近關閉的。未登入時 account 為 undefined，不讀取。
 * 重新確認身分期間 confirmed 為 false，保留上次的結果但不讀取。
 */
export function useMyRooms(
  account: string | undefined,
  { confirmed = true, select }: { confirmed?: boolean; select?: (rooms: Room[]) => Room[] } = {},
) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.myRooms(), account ?? null],
    queryFn: ({ signal }) => readAs(account, () => getMyRooms(signal)),
    enabled: (query) => account !== undefined && confirmed && canRead(query),
    ...(select && { select }),
  });
}

/** 帳號所有角色的待審申請。未登入時 account 為 undefined，不讀取。 */
export function useMyApplications(account: string | undefined) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.myApplications(), account ?? null],
    queryFn: ({ signal }) => readAs(account, () => getPendingApplications(undefined, signal)),
    enabled: (query) => account !== undefined && canRead(query),
  });
}

export function useMyHistory(account: string) {
  const readAs = useReadAs();
  return usePages([...partyKeys.myHistory(), account], (cursor, signal) =>
    readAs(account, () => getHistory(cursor, signal)),
  );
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

interface Target {
  partyId: string;
  account: string;
}
interface Entrant {
  characterId: string;
  password?: Password | undefined;
}

function entrant({ characterId, password }: Entrant) {
  return { character_id: characterId, ...(password && { password: password.value }) };
}

/**
 * 進房、入席、離隊、申請的送出與審核，以及房間設定與席位的修改。成功時等房間重讀完才結束，
 * 接著顯示的就是最新內容。
 * 失敗時立即回報，重讀在背景進行。
 */
export function usePartyWrites() {
  const client = useQueryClient();
  const refreshLists = useRefreshLists();
  const keyed = useIntentKey();
  const partyOptions = usePartyOptions();
  const mutate = useSecretMutation((send: () => Promise<unknown>) => send());

  /** intent 分辨是不是同一個操作，見 useIntentKey。密碼只留在 send 裡。 */
  async function write<Result>(
    { partyId, account }: Target,
    intent: (string | undefined)[],
    send: (key: string) => Promise<Result>,
    password?: Password,
  ) {
    function refresh() {
      refreshLists();
      return Promise.all([
        client.invalidateQueries({
          queryKey: partyOptions(partyId, account).queryKey,
          refetchType: 'all',
        }),
        client.invalidateQueries({ queryKey: partyKeys.applications(partyId) }),
      ]);
    }
    let result;
    try {
      result = (await mutate(() => keyed([partyId, ...intent].join(), send))) as Result;
    } catch (error) {
      const limit = password ? partyKeys.passwordRetryAt() : partyKeys.writeRetryAt();
      rememberLimit(client, limit, error);
      void refresh();
      throw error;
    }
    await refresh();
    return result;
  }

  return {
    visit: (target: Target, visitor: Entrant) =>
      write(
        target,
        ['visit', visitor.characterId, visitor.password?.id],
        (key) => visitParty(target.partyId, entrant(visitor), key),
        visitor.password,
      ),
    join: (target: Target, slotId: string, member: Entrant) =>
      write(
        target,
        ['join', slotId, member.characterId, member.password?.id],
        (key) => joinParty(target.partyId, { ...entrant(member), slot_id: slotId }, key),
        member.password,
      ),
    apply: (target: Target, slotId: string, applicant: Entrant) =>
      write(
        target,
        ['apply', slotId, applicant.characterId, applicant.password?.id],
        (key) =>
          applyToParty(target.partyId, { ...entrant(applicant), preferred_slot_id: slotId }, key),
        applicant.password,
      ),
    /** 沒有指定角色時，讓本人的所有角色離隊。last 代表離隊後帳號沒有角色在這支隊伍。 */
    leave: (target: Target, characterId: string | undefined, last: boolean) =>
      write(target, ['leave', characterId], async (key) => {
        await leaveParty(target.partyId, characterId, key);
        // 重讀可能失敗，先移除才不會留著已經離開的隊伍。
        if (last)
          client.setQueriesData<Room[]>({ queryKey: partyKeys.myRooms() }, (rooms) =>
            rooms?.filter(({ id }) => id !== target.partyId),
          );
      }),
    confirm: (target: Target) =>
      write(target, ['confirm'], (key) => confirmLiveness(target.partyId, key)),
    kick: (target: Target, memberId: string) =>
      write(target, ['kick', memberId], (key) => kickMember(target.partyId, memberId, key)),
    withdraw: (target: Target, applicationId: string) =>
      write(target, ['withdraw', applicationId], async (key) => {
        await withdrawApplication(target.partyId, applicationId, key);
        client.setQueriesData<OwnApplication[]>(
          { queryKey: partyKeys.myApplications() },
          (applications) => applications?.filter(({ id }) => id !== applicationId),
        );
      }),
    review: (target: Target, applicationId: string, action: 'accept' | 'reject') =>
      write(target, ['review', applicationId, action], (key) =>
        reviewApplication(target.partyId, applicationId, action, key),
      ),
    /** password 是新的房間密碼，不出現在 changes。 */
    update: (
      target: Target,
      changes: Omit<Parameters<typeof updateParty>[1], 'password'>,
      password: Password | undefined,
    ) =>
      write(target, ['update', JSON.stringify(changes), password?.id], (key) =>
        updateParty(
          target.partyId,
          { ...changes, ...(password && { password: password.value }) },
          key,
        ),
      ),
    replaceSlots: (target: Target, body: Parameters<typeof replaceSlots>[1]) =>
      write(target, ['replace', JSON.stringify(body)], (key) =>
        replaceSlots(target.partyId, body, key),
      ),
    updateSlot: (target: Target, slotId: string, changes: Parameters<typeof updateSlot>[2]) =>
      write(target, ['slot', slotId, JSON.stringify(changes)], (key) =>
        updateSlot(target.partyId, slotId, changes, key),
      ),
  };
}

/** 離開房間後畫面會回到大廳，不重讀這間房，只讓下次進入時重新讀取。 */
export function useLeaveVisit(partyId: string) {
  const client = useQueryClient();
  const keyed = useIntentKey();
  return useMutation({
    networkMode: 'always',
    mutationFn: () => keyed(partyId, (key) => leaveVisit(partyId, key)),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: partyKeys.detail(partyId), refetchType: 'none' }),
    onError: (error) => {
      rememberLimit(client, partyKeys.writeRetryAt(), error);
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

/**
 * 關閉後畫面會回到大廳，不重讀這間房。失敗時資格可能已經改變，重讀後顯示實際狀態。
 * 錯誤是 PARTY_NOT_FOUND 或 ACCESS_FORBIDDEN 時，房間還開著，但本人已經不是房主。
 */
export function useCloseParty(partyId: string) {
  const client = useQueryClient();
  const { data: me } = useMe();
  const readAs = useReadAs();
  const refreshLists = useRefreshLists();
  const keyed = useIntentKey();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      try {
        await keyed(partyId, (key) => closeParty(partyId, key));
      } catch (error) {
        if (!isNotFound(error)) throw error;
        // 房間隱藏時，不是房主也是相同的錯誤。讀不到或已關閉，才和這次關閉成功相同。
        // 結果不放進快取，畫面才不會在回到大廳之前先改變。
        const { signal } = new AbortController();
        const open = await readAs(accountOf(me), () => getParty(partyId, signal)).then(
          ({ status }) => status !== 'CLOSED',
          (reason: unknown) => {
            if (isNotFound(reason)) return false;
            throw reason;
          },
        );
        if (open) throw error;
      }
    },
    onError: (error) => {
      rememberLimit(client, partyKeys.writeRetryAt(), error);
    },
    onSettled: (_, error) => {
      refreshLists();
      void client.invalidateQueries({
        queryKey: partyKeys.detail(partyId),
        refetchType: error ? 'active' : 'none',
      });
    },
  });
}

export function useQuickJoin() {
  const client = useQueryClient();
  const keyed = useIntentKey();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ account, filters }: { account: string; filters: LobbyFilters }) =>
      keyed(JSON.stringify([account, filters]), (key) => quickJoin(filters, key)),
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
