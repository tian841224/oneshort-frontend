import {
  focusManager,
  skipToken,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
  type QueryState,
} from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  canRead,
  NetworkError,
  notifySessionChanged,
  onSessionEvent,
  outdateReads,
  readCurrent,
  rememberLimit,
  restartQueries,
  retryDeadline,
  useIntentKey,
  usePages,
  useRetryAt,
  useRetrySeconds,
  useSecretMutation,
  ApiError,
  type ErrorCode,
} from '../../shared/api';
import {
  isRevoked,
  refetchType,
  useRealtimeEvent,
  useRealtimeReset,
  useThrottledReread,
} from '../../shared/realtime';
import { useConfirmAccount, useConfirmMember, useMemberWrite } from '../identity';
import {
  loseGuildRole,
  partyKeys,
  regainGuildRole,
  revokeGuildParties,
  useGuildRevoked,
} from '../party';
import { guildChanged } from './copy';
import { orderedMembers } from './rules';
import {
  changeGuildRole,
  createAnnouncement,
  createGuild,
  deleteAnnouncement,
  disbandGuild,
  getAnnouncements,
  getGuild,
  getGuildCalendar,
  getGuildParties,
  getGuilds,
  getJoinRequests,
  getMembers,
  getMyGuilds,
  joinGuild,
  kickGuildMember,
  leaveGuild,
  readIcon,
  reviewJoinRequest,
  transferGuild,
  updateAnnouncement,
  updateGuild,
  type Announcement,
  type GuildAction,
  type GuildDetail,
  type GuildFilters,
  type MyGuild,
  type UpdateGuild,
} from './api';

const details = ['guild', 'detail'] as const;
export const guildKeys = {
  lists: () => ['guild', 'list'] as const,
  mine: () => ['guild', 'mine'] as const,
  detail: (id: string) => [...details, id] as const,
  members: (id: string) => ['guild', 'members', id] as const,
  requests: (id: string) => ['guild', 'requests', id] as const,
  announcements: (id: string) => ['guild', 'announcements', id] as const,
  calendar: (id: string) => ['guild', 'calendar', id] as const,
  denied: (id: string, account: string | null | undefined) =>
    ['guild', 'denied', id, account] as const,
  retry: () => ['guild', 'write-retry-at'] as const,
};

/** 後端以這些原因拒絕時，無法確認本人還有沒有會籍或職務。 */
export const accessErrors = new Set<ErrorCode | null>([
  'ACCESS_FORBIDDEN',
  'ACCESS_MEMBER_REQUIRED',
  'ACCESS_SESSION_REQUIRED',
  'GUILD_FORBIDDEN',
  'GUILD_NOT_FOUND',
  'GUILD_MEMBER_NOT_FOUND',
  'IDENTITY_ACCOUNT_BANNED',
]);

/** 升降其他成員只改變主要成員與名單，不影響本人的會籍、待審申請與公告。 */
export function memberRoleQueries(guildId: string) {
  return [guildKeys.detail(guildId), guildKeys.members(guildId)];
}

/** 不等下一次推播。先撤下舊職務與受限清單，確認會籍後才可繼續讀取。 */
export function recheckGuildAccess(client: QueryClient, guildId: string, deniedAccount?: string) {
  // 明確拒絕與一般重讀不同。即使重讀失敗或隨即復職，先前的操作也必須失效。
  if (deniedAccount) {
    const denied = guildKeys.denied(guildId, deniedAccount);
    if (client.getQueryState(denied)) client.setQueryData<number>(denied, (n = 0) => n + 1);
  }
  const detail = guildKeys.detail(guildId);
  for (const queryKey of [
    guildKeys.requests(guildId),
    guildKeys.members(guildId),
    guildKeys.announcements(guildId),
    partyKeys.guild(guildId),
    guildKeys.calendar(guildId),
    detail,
  ]) {
    void client.cancelQueries({ queryKey });
    // 保留觀察者掛載前的更新次數與限流資訊，避免把接下來的新資料誤判成舊快取。
    for (const query of client.getQueryCache().findAll({ queryKey }))
      query.setState({ data: undefined, dataUpdatedAt: 0, status: 'pending' });
  }
  return client.invalidateQueries({ queryKey: detail });
}

/** 切回前景時連線可能還在。重驗再快，也要先卸下訂閱，等最後一次核對完成才恢復。 */
function useGuildReset(recheck: () => Promise<void> | undefined) {
  const [checking, setChecking] = useState<Promise<void>>();
  function reset() {
    setChecking(recheck());
  }
  useRealtimeReset(reset);
  const check = useEffectEvent(reset);
  useLayoutEffect(() => {
    const stopFocus = focusManager.subscribe((focused) => {
      if (focused) check();
    });
    const stopSession = onSessionEvent((reason) => {
      if (reason !== 'member-required') check();
    });
    return () => {
      stopFocus();
      stopSession();
    };
  }, []);
  useEffect(() => {
    if (!checking) return;
    const finish = () => {
      setChecking((current) => (current === checking ? undefined : current));
    };
    void checking.then(finish, finish);
  }, [checking]);
  return !!checking;
}

export function useGuilds(filters: GuildFilters) {
  return usePages([...guildKeys.lists(), filters], (cursor, signal) =>
    getGuilds(filters, cursor, signal),
  );
}

/** 離頁丟棄會籍與職務，只保留同一帳號、同一資源的限流期限供重新進頁時倒數。 */
function useReadLimit(queryKey: QueryKey) {
  const client = useQueryClient();
  const limitKey = ['guild-read-limit', ...queryKey];
  const { data: limit } = useQuery<{ error: ApiError; errorUpdatedAt: number }>({
    queryKey: limitKey,
    queryFn: skipToken,
    gcTime:
      (client.getQueryData<{ error: ApiError }>(limitKey)?.error.retryAfterSeconds ?? 0) * 1000,
  });
  return {
    limit,
    enabled: (query: Parameters<typeof canRead>[0]) =>
      canRead(query) && (!limit || Date.now() >= retryDeadline(limit.error, limit.errorUpdatedAt)),
    read: async <T>(fetchPage: () => Promise<T>) => {
      try {
        return await fetchPage();
      } catch (error) {
        if (error instanceof ApiError && retryDeadline(error, 0)) {
          client.setQueryData(limitKey, { error, errorUpdatedAt: Date.now() });
        }
        throw error;
      }
    },
  };
}

function useGuildRead<T>(
  queryKey: QueryKey,
  enabled: boolean,
  read: (signal: AbortSignal) => Promise<T>,
) {
  const { limit, enabled: allowed, read: checked } = useReadLimit(queryKey);
  const result = useQuery<T>({
    queryKey,
    gcTime: 0,
    enabled: (query) => enabled && allowed(query),
    queryFn: ({ signal }) => checked(() => read(signal)),
  });
  return result.isPending && result.fetchStatus === 'idle' && limit
    ? { ...result, ...limit, isError: true }
    : result;
}

/** 核對期間保留原入會時間與限流倒數，舊清單和進行中的請求都不能授予存取權。 */
function suspendMemberships(client: QueryClient, account: string) {
  const filter = { queryKey: [...guildKeys.mine(), account], exact: true };
  void client.cancelQueries(filter);
  const query = client.getQueryCache().find(filter);
  if (query?.state.status === 'success') query.setState({ status: 'pending' });
}

/** 撤銷不依賴聊天室或任何特定頁面是否載入。第一份會籍未回覆前也要作廢舊的詳情。 */
function useGuildRevocation(account: string | undefined) {
  const client = useQueryClient();
  const queryKey = [...guildKeys.mine(), account];
  const reread = useThrottledReread(queryKey);
  function remove(lost: (id: string) => boolean) {
    if (!account) return;
    const fetching = client.isFetching({ queryKey });
    const removed = forgetGuilds(client, lost, account);
    if (!removed.length && !fetching) return;
    const affected = new Set(removed);
    for (const [key] of client.getQueriesData({ queryKey: details })) {
      const [, , id, owner] = key;
      if (account === owner && typeof id === 'string' && lost(id)) affected.add(id);
    }
    for (const id of affected) void recheckGuildAccess(client, id);
    reread();
  }
  useGuildRevoked(account, remove, (guild) => {
    if (account) demote(client, account, guild);
  });
  return (guildId: string) => {
    const lost = (id: string) => id === guildId;
    if (account) revokeGuildParties(client, account, lost);
    remove(lost);
  };
}

// 同一份清單可能同時被公會頁與聊天觀察。取消會還原上次成功狀態，重建後更新次數又從零開始。
// 每次讀取只在原查詢收到新結果時生效，讀取中的上一版僅供比對職務與入會時間。
const membershipReads = new WeakMap<
  object,
  {
    signal: AbortSignal;
    before: number;
    previous: symbol | null;
    version: symbol;
  }
>();

function membershipCheck(client: QueryClient, account: string | null | undefined) {
  const query = client.getQueryCache().find<MyGuild[]>({
    queryKey: [...guildKeys.mine(), account],
    exact: true,
  });
  const read = query && membershipReads.get(query);
  const received =
    query && read && !read.signal.aborted && query.state.dataUpdateCount > read.before;
  return {
    query,
    version: received ? read.version : (read?.previous ?? null),
    checking: confirmingMembership(query?.state) || (!!read && !received),
  };
}

export function useMyGuilds(accountId: string | undefined, confirmed = true) {
  const confirm = useConfirmAccount();
  const confirmMember = useConfirmMember();
  const onGuildAccessLost = useGuildRevocation(accountId);
  const client = useQueryClient();
  const key = [...guildKeys.mine(), accountId];
  function refreshMemberships() {
    void restartQueries(client, { queryKey: key, refetchType: refetchType() });
  }
  // 公會頁和聊天室共用這次更新，避免稍後又重讀同一份清單而中斷已確認的操作。
  useRealtimeEvent('guild.updated', ({ data }) => {
    if (accountId && membership(client, accountId, data.guild_id)) refreshMemberships();
  });
  // 這是本人的審核結果。通知前送出的清單不能恢復發送，也不能等下一輪合併重讀。
  useRealtimeEvent('guild.join_request.reviewed', ({ room }) => {
    if (accountId && room === 'account:' + accountId) refreshMemberships();
  });
  // 公會頁與聊天室都能獨立掛載。身分先於連線恢復時也要重新核對入會時間。
  useLayoutEffect(() => {
    if (accountId && !confirmed) suspendMemberships(client, accountId);
  }, [accountId, client, confirmed]);
  const checking = useGuildReset(() => {
    if (!accountId) return;
    suspendMemberships(client, accountId);
    return client.invalidateQueries({ queryKey: key });
  });
  const mine = useGuildRead<MyGuild[]>(key, !!accountId && confirmed, async (signal) => {
    if (!accountId) throw new Error('尚未確認會員身分');
    const { query, version } = membershipCheck(client, accountId);
    if (!query) throw new Error('無法核對已加入清單');
    const started = query.state.data;
    membershipReads.set(query, {
      signal,
      before: query.state.dataUpdateCount,
      previous: version,
      version: Symbol(),
    });
    async function load(account: string) {
      await confirm(account);
      signal.throwIfAborted();
      const items = await getMyGuilds(signal);
      signal.throwIfAborted();
      // 空清單不會開放任何房間，只需等進行中的身分核對結束。有會籍才另外核對 Cookie。
      if (items.length) await confirmMember(account);
      else await confirm(account);
      signal.throwIfAborted();
      return items;
    }
    // 會籍清單只去除一家會被當成已確認離會，因此整份重讀。
    const items = await readCurrent(client, key, () => load(accountId));
    const previous = client.getQueryData<MyGuild[]>(key);
    const joined = new Map(started?.map(({ id, joined_at }) => [id, joined_at]));
    const confirmed = items.filter(({ id, joined_at }) => {
      // 清單請求送出後才確認離會，不能讓這份回覆恢復原會籍。
      const original = joined.get(id);
      if (original === joined_at && started !== previous && !membership(client, accountId, id))
        return false;
      const detail = client.getQueryData<GuildDetail>([...guildKeys.detail(id), accountId]);
      if (newerMembership(detail, accountId, joined_at)) return false;
      if (original && original !== joined_at) void recheckGuildAccess(client, id);
      return true;
    });
    const current = new Map(confirmed.map((item) => [item.id, item]));
    // 首次完整清單與明確離會都要涵蓋尚未載入的在隊清單。正常重讀不反覆中斷進房。
    const listed = new Set(items.map(({ id }) => id));
    const removed = previous?.some(({ id }) => !listed.has(id));
    revokeGuildParties(
      client,
      accountId,
      (id) => !listed.has(id),
      removed ? 'membership' : previous ? 'list' : 'firstList',
    );
    for (const former of previous ?? []) {
      const item = current.get(former.id);
      if (item && item.joined_at !== former.joined_at)
        revokeGuildParties(client, accountId, (id) => id === former.id);
      else if (former.my_role !== 'MEMBER' && item?.my_role === 'MEMBER')
        loseGuildRole(client, accountId, former.id);
    }
    for (const { id, my_role } of confirmed)
      if (my_role !== 'MEMBER') regainGuildRole(client, accountId, id);
    return confirmed;
  });
  const state = useMembershipState(accountId);
  const check = membershipCheck(client, accountId);
  return {
    ...mine,
    state,
    version: check.version,
    checking: check.checking,
    isFetchedAfterMount: mine.isFetchedAfterMount && !checking,
    onGuildAccessLost,
  };
}

function membership(client: QueryClient, account: string, guild: string) {
  return client
    .getQueryData<MyGuild[]>([...guildKeys.mine(), account])
    ?.find(({ id }) => id === guild);
}

// 兩支 API 都回傳 UTC。移除結尾的 Z 後比較，保留同一毫秒內的入會先後。
function newerMembership(guild: GuildDetail | undefined, account: string, joinedAt: string) {
  const officer = guild?.officers.find(({ account_id }) => account_id === account);
  return !!officer && officer.joined_at.slice(0, -1) > joinedAt.slice(0, -1);
}

/** 依已確認的結果修改會籍清單，不算成核對成功，進行中的重讀照常繼續。 */
function amendMemberships(
  client: QueryClient,
  account: string,
  change: (items: MyGuild[]) => MyGuild[],
) {
  const queryKey = [...guildKeys.mine(), account];
  const query = client.getQueryCache().find<MyGuild[]>({ queryKey, exact: true });
  const state = query?.state;
  if (!query || !state?.data) return false;
  const data = change(state.data);
  if (
    data.length === state.data.length &&
    data.every((item, index) => item === state.data?.[index])
  )
    return false;
  // 更新重讀取消時可回復的資料。
  if (state.status === 'success' && state.fetchStatus !== 'idle')
    client.setQueryData(queryKey, data);
  query.setState({ ...state, data });
  return true;
}

/** 只撤回已確認失效的那一次入會，保留正在核對其他公會與新會籍的請求。 */
function retireMembership(client: QueryClient, account: string, guild: string, joinedAt: string) {
  const retired = amendMemberships(client, account, (items) =>
    items.filter((item) => item.id !== guild || item.joined_at !== joinedAt),
  );
  if (retired) revokeGuildParties(client, account, (id) => id === guild);
}

/**
 * 本人不再是幹部。收起本人管理的房間，不影響會員仍可使用的內容。同時更新會籍清單的職務，
 * 降職前送出的清單不採用。
 */
export function demote(client: QueryClient, account: string, guildId: string) {
  const demoted = (item: MyGuild) => item.id === guildId && item.my_role !== 'MEMBER';
  loseGuildRole(client, account, guildId);
  outdateReads(client, guildKeys.mine(), account, demoted);
  amendMemberships(client, account, (items) =>
    items.map((item) => (demoted(item) ? { ...item, my_role: 'MEMBER' } : item)),
  );
}

function confirmingMembership(list: QueryState | undefined) {
  return list?.status !== 'success' || list.fetchStatus !== 'idle' || list.isInvalidated;
}

/** 畫面開放操作後還要等待會員核對。送出前重新比對快取，不能只依賴上一次渲染。 */
export function useGuildWriteAccess(guildId: string, account: string | null) {
  const client = useQueryClient();
  const detailKey = [...guildKeys.detail(guildId), account];
  const deniedKey = guildKeys.denied(guildId, account);
  const denied = client.getQueryData<number>(deniedKey);
  const original = account && membership(client, account, guildId)?.joined_at;
  const role = client.getQueryData<GuildDetail>(detailKey)?.my_role;
  return () => {
    const detail = client.getQueryState<GuildDetail>(detailKey);
    if (
      !account ||
      !original ||
      !role ||
      denied !== client.getQueryData(deniedKey) ||
      membershipCheck(client, account).checking ||
      confirmingMembership(detail)
    )
      return false;
    const current = detail?.data;
    const officer = current?.officers.find(({ account_id }) => account_id === account);
    return (
      current?.my_role === role &&
      membership(client, account, guildId)?.joined_at === original &&
      (!officer || officer.joined_at === original)
    );
  };
}

/** 公會頁與聊天室同步觀察撤銷，避免倒數重送早於清單的批次更新。 */
function useMembershipState(account: string | undefined) {
  const client = useQueryClient();
  const subscribe = useCallback(
    (notify: () => void) => {
      const cache = client.getQueryCache();
      const filter = { queryKey: [...guildKeys.mine(), account], exact: true };
      return cache.subscribe((event) => {
        if (event.type === 'updated' && event.query === cache.find(filter)) notify();
      });
    },
    [client, account],
  );
  return useSyncExternalStore(subscribe, () =>
    account ? client.getQueryState<MyGuild[]>([...guildKeys.mine(), account]) : undefined,
  );
}

/** 只撤下失效的會籍。保留其他公會的核對狀態，避免把本機篩選當成伺服器確認。 */
function forgetGuilds(client: QueryClient, lost: (id: string) => boolean, accountId?: string) {
  const prefix = accountId ? [...guildKeys.mine(), accountId] : guildKeys.mine();
  const removed: string[] = [];
  for (const [queryKey, items] of client.getQueriesData<MyGuild[]>({ queryKey: prefix })) {
    void client.cancelQueries({ queryKey, exact: true });
    if (!items) continue;
    const kept = items.filter(({ id }) => {
      if (!lost(id)) return true;
      removed.push(id);
      return false;
    });
    if (kept.length !== items.length)
      client.getQueryCache().find({ queryKey, exact: true })?.setState({ data: kept });
  }
  return removed;
}

/** 詳情與成員專屬資源都能先證實失權。立即撤下對話，不能等較慢的已加入清單。 */
function removeMembership(client: QueryClient, guildId: string, account: string) {
  const queryKey = [...guildKeys.mine(), account];
  const state = client.getQueryState<MyGuild[]>(queryKey);
  const listed = state?.data?.find(({ id }) => id === guildId);
  if (listed && state?.fetchStatus === 'fetching') {
    retireMembership(client, account, guildId, listed.joined_at);
    return;
  }
  revokeGuildParties(client, account, (id) => id === guildId);
  if (!listed) {
    // 沒有先前的入會時間可以比對。讀取中的清單若仍列出這個公會，分不出先後，由它重讀一次。
    outdateReads(client, guildKeys.mine(), account, ({ id }: MyGuild) => id === guildId);
    return;
  }
  forgetGuilds(client, (id) => id === guildId, account);
  void restartQueries(client, { queryKey });
}

/** 讀取期間清單已確認會籍時，較早送出的拒絕不能撤下它，改以重讀的詳情為準。 */
function confirmedSince(
  client: QueryClient,
  guildId: string,
  account: string,
  version: symbol | null,
) {
  return (
    membershipCheck(client, account).version !== version && !!membership(client, account, guildId)
  );
}

/**
 * 只有幹部專屬讀取被拒時，會員仍然可以聊天。公會不存在則一併撤下會籍。
 * 登入或帳號狀態的拒絕也先當成降職，重讀確認仍是幹部就清除紀錄，之後真正降職時仍會收起。
 */
function rejectGuildRead(
  client: QueryClient,
  guildId: string,
  account: string,
  error: ApiError,
  version: symbol | null,
  officersOnly = false,
) {
  if (
    (error.status === 401 && error.code !== 'ACCESS_SESSION_REQUIRED') ||
    error.code === 'IDENTITY_ACCOUNT_BANNED'
  )
    notifySessionChanged();
  if (!officersOnly || error.code === 'GUILD_NOT_FOUND') {
    if (!confirmedSince(client, guildId, account, version))
      removeMembership(client, guildId, account);
  } else demote(client, account, guildId);
  void recheckGuildAccess(client, guildId, account);
}

/** 詳情含本人職務。跨分頁換帳號時，不能將新身分的權限存到前一個帳號。 */
export function useGuild(guildId: string, accountId: string | null | undefined) {
  const client = useQueryClient();
  const checkOwner = useConfirmMember();
  const memberships = useMyGuilds(accountId ?? undefined);
  const { state: mine, isFetchedAfterMount: fresh, error: listError, errorUpdatedAt } = memberships;
  const listed = mine?.data?.find(({ id }) => id === guildId);
  const detailKey = [...guildKeys.detail(guildId), accountId === undefined ? 'unknown' : accountId];
  type Detail = GuildDetail & { listVersion?: symbol | null };
  const query = useGuildRead<Detail>(
    detailKey,
    accountId !== undefined,
    async function read(signal): Promise<Detail> {
      const listVersion = membershipCheck(client, accountId).version;
      try {
        const guild = await getGuild(guildId, signal);
        if (!accountId) return { ...guild, my_role: null };
        signal.throwIfAborted();
        await checkOwner(accountId);
        signal.throwIfAborted();
        const listed = membership(client, accountId, guildId);
        // 較新的詳情只撤回已核對的那一次入會，不再用同一份衝突清單反覆重讀詳情。
        const lost =
          guild.my_role === null && membershipCheck(client, accountId).version === listVersion;
        if (lost || (listed && newerMembership(guild, accountId, listed.joined_at))) {
          // 只有從成員變成非成員才主動補讀。補讀仍衝突時直接撤回，不重複啟動查詢。
          if (!listed || (!guild.my_role && client.getQueryData<GuildDetail>(detailKey)?.my_role))
            removeMembership(client, guildId, accountId);
          else retireMembership(client, accountId, guildId, listed.joined_at);
        }
        const previous = client.getQueryData<GuildDetail>(detailKey)?.my_role;
        if (previous && previous !== 'MEMBER' && guild.my_role === 'MEMBER')
          demote(client, accountId, guildId);
        // 讀取期間清單已更新時，這份詳情可能較舊，職務以清單為準。
        else if (
          guild.my_role &&
          guild.my_role !== 'MEMBER' &&
          membershipCheck(client, accountId).version === listVersion
        )
          regainGuildRole(client, accountId, guildId);
        return { ...guild, listVersion };
      } catch (error) {
        if (
          accountId &&
          !signal.aborted &&
          error instanceof ApiError &&
          error.code === 'GUILD_NOT_FOUND'
        ) {
          if (confirmedSince(client, guildId, accountId, listVersion)) return read(signal);
          removeMembership(client, guildId, accountId);
        }
        throw error;
      }
    },
  );
  const checking = useGuildReset(() =>
    accountId && (listed || query.data?.my_role) ? recheckGuildAccess(client, guildId) : undefined,
  );
  // 兩份回應的先後順序不固定。只採用核對清單後才開始讀取的詳情來解決衝突。
  const officer = query.data?.officers.find(({ account_id }) => account_id === accountId);
  const differentTime = !!officer && !!listed && officer.joined_at !== listed.joined_at;
  const conflict =
    query.data?.listVersion !== undefined &&
    mine?.status === 'success' &&
    memberships.version !== query.data.listVersion &&
    ((listed?.my_role ?? null) !== query.data.my_role || differentTime);
  // undefined 代表尚待核對，null 才是清單已確認沒有會籍。舊快取只用來保留草稿。
  const joinedAt = fresh && mine?.status === 'success' ? (listed?.joined_at ?? null) : undefined;
  // 只等與非成員詳情同時查詢的清單。核對後的背景更新不能中斷非成員的入會申請。
  const checkingLoss =
    query.data?.my_role === null &&
    mine?.fetchStatus === 'fetching' &&
    memberships.version === query.data.listVersion;
  const waiting = (!!query.data?.my_role && (!joinedAt || differentTime)) || checkingLoss;
  const mismatch = waiting && !checkingLoss && !conflict && fresh && mine?.status === 'success';
  // 詳情可能已讀到剛生效的入會，清單卻早一步回覆。自動補讀一次，仍不一致就留給使用者重試。
  const retried = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (conflict) {
      // 先收起舊畫面，等進行中的清單確認是否已重新入會，避免中途再用舊詳情取消核對。
      if (mine.fetchStatus === 'idle') void recheckGuildAccess(client, guildId);
    } else if (query.data && !waiting) {
      retried.current = undefined;
    } else if (
      mismatch &&
      accountId &&
      mine.fetchStatus === 'idle' &&
      retried.current !== accountId
    ) {
      retried.current = accountId;
      void client.invalidateQueries({ queryKey: [...guildKeys.mine(), accountId] });
    }
  }, [accountId, client, conflict, guildId, mine?.fetchStatus, mismatch, query.data, waiting]);
  return {
    ...query,
    ...(waiting && {
      error: listError ?? (mismatch ? new ApiError({ status: 0, detail: guildChanged }) : null),
      errorUpdatedAt,
      fetchStatus: mine?.fetchStatus ?? 'idle',
      isFetching: mine?.fetchStatus === 'fetching',
      refetch: async () => {
        await restartQueries(client, { queryKey: [...guildKeys.mine(), accountId] });
        return query.refetch();
      },
    }),
    isFetchedAfterMount: query.isFetchedAfterMount && !checking && !conflict && !waiting,
    memberships,
    joinedAt,
    listed,
    confirming: !fresh || memberships.checking,
  };
}

export function useGuildLimits() {
  return useRetrySeconds(useRetryAt(guildKeys.retry()));
}

export function useGuildAnnouncements(guildId: string, accountId: string | undefined) {
  const confirm = useConfirmAccount();
  const confirmMember = useConfirmMember();
  const client = useQueryClient();
  const key = [...guildKeys.announcements(guildId), accountId];
  const detailKey = [...guildKeys.detail(guildId), accountId];
  const query = useGuildRead(key, !!accountId, async (signal) => {
    if (!accountId) throw new Error('尚未確認會員身分');
    await confirm(accountId);
    signal.throwIfAborted();
    const { version } = membershipCheck(client, accountId);
    try {
      const items = await getAnnouncements(guildId, signal);
      signal.throwIfAborted();
      await confirmMember(accountId);
      return items;
    } catch (error) {
      if (!signal.aborted && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        rejectGuildRead(client, guildId, accountId, error, version);
      }
      throw error;
    }
  });
  return {
    ...query,
    // 在鎖定會員寫入前完成讀取，避免持鎖等待核對身分的查詢。
    async reread() {
      const completed = await Promise.all(
        [detailKey, key].map(async (queryKey) => {
          const before = client.getQueryState(queryKey)?.dataUpdateCount;
          await restartQueries(client, { queryKey, exact: true });
          const after = client.getQueryState(queryKey)?.dataUpdateCount;
          return before !== undefined && after !== undefined && after > before;
        }),
      );
      return completed.every(Boolean);
    },
    current(role: GuildDetail['my_role'], valid: (items: Announcement[]) => boolean) {
      const list = client.getQueryState<Announcement[]>(key);
      const detail = client.getQueryState<GuildDetail>(detailKey);
      return (
        list?.status === 'success' &&
        list.fetchStatus === 'idle' &&
        !list.isInvalidated &&
        !!list.data &&
        valid(list.data) &&
        detail?.status === 'success' &&
        detail.fetchStatus === 'idle' &&
        !detail.isInvalidated &&
        detail.data?.my_role === role
      );
    },
  };
}

/** 頁面暫時無法核對會籍時保留表單的擁有者，僅用於維持草稿，不能做為存取依據。 */
export function useGuildFormOwner(
  guildId: string,
  guild: GuildDetail | undefined,
  account: string | null | undefined,
  { joinedAt, listed, memberships, data }: ReturnType<typeof useGuild>,
) {
  const client = useQueryClient();
  const [owner, setOwner] = useState<{
    guild: GuildDetail;
    account: string;
    listVersion: symbol | null;
    denied: number;
    joinedAt: string | null | undefined;
    key: string;
  }>();
  const { data: denied = 0 } = useQuery<number>({
    queryKey: guildKeys.denied(guildId, account === undefined ? owner?.account : account),
    queryFn: skipToken,
    gcTime: 0,
  });
  // 重驗時公會訂閱會卸載，帳號房仍可能送來撤銷。失去管理權後即使復職也不能沿用舊操作。
  function recheckRole(revoked: boolean) {
    if (revoked) setOwner(undefined);
    void recheckGuildAccess(client, guildId);
    void restartQueries(client, { queryKey: guildKeys.mine(), refetchType: refetchType() });
  }
  useRealtimeEvent('guild.member_role_changed', ({ data }) => {
    if (data.guild_id === guildId && data.account_id === (account ?? owner?.account))
      recheckRole(data.role !== owner?.guild.my_role);
  });
  useRealtimeEvent('guild.member_left', ({ data }) => {
    if (owner?.guild.id === data.guild_id && owner.account === data.account_id) setOwner(undefined);
  });
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    const room = 'guild:' + guildId;
    if (isRevoked(data, room)) setOwner(undefined);
    else if ((account || owner) && isRevoked(data, room + ':officers'))
      recheckRole(owner?.guild.my_role !== 'MEMBER');
  });
  const list = memberships.state;
  const expired = !!owner?.joinedAt && joinedAt !== undefined && owner.joinedAt !== joinedAt;
  // 詳情先確認降職時不等清單。清單則只採信開放本次操作後完成的核對。
  const roleChanged =
    owner &&
    ((data !== undefined && data.my_role !== owner.guild.my_role) ||
      (list?.status === 'success' &&
        owner.listVersion !== memberships.version &&
        (listed?.my_role ?? null) !== owner.guild.my_role));
  if (
    owner &&
    ((account !== undefined && owner.account !== account) ||
      expired ||
      roleChanged ||
      denied !== owner.denied)
  ) {
    setOwner(undefined);
    return;
  }
  if (guild && account && owner?.guild !== guild && (!guild.my_role || joinedAt)) {
    const membership = guild.my_role ? joinedAt : null;
    setOwner({
      guild,
      account,
      listVersion: memberships.version,
      denied,
      joinedAt: membership,
      key: JSON.stringify([account, guild.id, guild.my_role, membership, denied]),
    });
  }
  return owner;
}

function useMemberPages<T>(
  queryKey: QueryKey,
  guildId: string,
  accountId: string | null,
  fetchPage: (
    guildId: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => Promise<{ items: T[]; next_cursor: string | null }>,
) {
  const client = useQueryClient();
  const confirm = useConfirmAccount();
  const confirmMember = useConfirmMember();
  const key = [...queryKey, accountId];
  const { limit, enabled, read } = useReadLimit(key);
  const result = usePages<T>(
    key,
    (cursor, signal) =>
      read(async () => {
        if (!accountId) throw new Error('尚未確認會員身分');
        await confirm(accountId);
        signal.throwIfAborted();
        const { version } = membershipCheck(client, accountId);
        try {
          const page = await fetchPage(guildId, cursor, signal);
          signal.throwIfAborted();
          await confirmMember(accountId);
          return page;
        } catch (error) {
          if (
            !signal.aborted &&
            error instanceof ApiError &&
            [401, 403, 404].includes(error.status)
          ) {
            rejectGuildRead(
              client,
              guildId,
              accountId,
              error,
              version,
              fetchPage === getJoinRequests,
            );
          }
          throw error;
        }
      }),
    { gcTime: 0, enabled: (query) => !!accountId && enabled(query) },
  );
  // 倒數期間推播或寫入可能已使前頁失效。收起舊列，重試時從第一頁重新核對。
  if (result.nextPageFailed && retryDeadline(result.error, 0))
    return { ...result, nextPageFailed: false };
  return result.isPending && result.fetchStatus === 'idle' && limit
    ? { ...result, ...limit, isError: true }
    : result;
}

export function useGuildMembers(guild: GuildDetail, accountId: string | null) {
  const query = useMemberPages(guildKeys.members(guild.id), guild.id, accountId, getMembers);
  return {
    ...query,
    data: query.data && orderedMembers(guild.officers, query.data, query.hasNextPage),
  };
}

export function useJoinRequests(guildId: string, accountId: string | null) {
  return useMemberPages(guildKeys.requests(guildId), guildId, accountId, getJoinRequests);
}

/** 本會的隊伍有變動，或卡片上的角色改名時重讀。 */
function useGuildPartyEvents(guildId: string, queryKey: QueryKey) {
  const reread = useThrottledReread(queryKey);
  useRealtimeEvent('parties.changed', ({ room }) => {
    if (room === 'guild:' + guildId) reread();
  });
  useRealtimeEvent('character.updated', reread);
}

/** 公會的隊伍。還不能確認身分或會籍時 accountId 為 null，不讀取。重新入會後不沿用原本的內容。 */
export function useGuildParties(guildId: string, accountId: string | null, joinedAt: string) {
  const key = [...partyKeys.guild(guildId), joinedAt];
  useGuildPartyEvents(guildId, key);
  return useMemberPages(key, guildId, accountId, getGuildParties);
}

/** 本人在公會的 BOSS 預約，讀取條件和 useGuildParties 相同。 */
export function useGuildCalendar(guildId: string, accountId: string | null, joinedAt: string) {
  const key = [...guildKeys.calendar(guildId), joinedAt];
  useGuildPartyEvents(guildId, key);
  return useMemberPages(key, guildId, accountId, getGuildCalendar);
}

/** 送出前重新核對帳號與會籍，再以 send 建立公會隊伍。沒有送出時說明原因。 */
export function useCreateGuildParty(guildId: string, accountId: string) {
  const client = useQueryClient();
  const write = useMemberWrite();
  const confirmed = useGuildWriteAccess(guildId, accountId);
  return async (send: () => Promise<string>) => {
    let { version } = membershipCheck(client, accountId);
    try {
      return await write(accountId, () => {
        if (!confirmed()) throw new ApiError({ status: 0, detail: guildChanged });
        ({ version } = membershipCheck(client, accountId));
        return send();
      });
    } catch (error) {
      // 不是成員時，後端和找不到隊伍回覆相同的錯誤。分身已刪除等其他原因留在視窗說明。
      if (
        error instanceof ApiError &&
        (accessErrors.has(error.code) || error.code === 'PARTY_NOT_FOUND')
      )
        rejectGuildRead(client, guildId, accountId, error, version);
      throw error;
    }
  };
}

export function useReadGuildIcon() {
  const client = useQueryClient();
  return (src: string) =>
    client.query({
      queryKey: ['guild', 'icon', src],
      queryFn: () => readIcon(src),
      retry: false,
      networkMode: 'always',
      gcTime: 0,
    });
}

function useGuildWrite<Input, Result>(
  send: (input: Input) => Promise<Result>,
  target?: { guildId: string; accountId: string | null; onDisbanded?: () => void },
  accessChange?: (input: Input, checking: boolean) => 'lost' | 'role' | undefined,
  changedQueries?: (input: Input) => QueryKey[] | undefined,
) {
  const client = useQueryClient();
  return useSecretMutation(async (input: Input) => {
    const guildId = target?.guildId;
    const joinedAt = () =>
      target?.accountId
        ? membership(client, target.accountId, target.guildId)?.joined_at
        : undefined;
    const original = joinedAt();
    const confirming = () =>
      !!original && (!joinedAt() || membershipCheck(client, target?.accountId).checking);
    function refresh(revoke = false, keepList = false) {
      const affected = changedQueries?.(input);
      if (affected && !revoke) {
        for (const queryKey of affected) void restartQueries(client, { queryKey });
        return;
      }
      if (!keepList) void restartQueries(client, { queryKey: guildKeys.mine() });
      void restartQueries(client, { queryKey: guildKeys.lists() });
      if (guildId) {
        if (revoke) {
          void recheckGuildAccess(client, guildId);
          return;
        }
        for (const queryKey of [
          guildKeys.detail(guildId),
          guildKeys.members(guildId),
          guildKeys.requests(guildId),
        ])
          void restartQueries(client, { queryKey });
      }
    }
    try {
      const result = await send(input);
      // 解散成功已確認公會不存在，與離會不同，不必等已卸載的表單或會籍清單。
      if (target?.onDisbanded && target.accountId) {
        target.onDisbanded();
        revokeGuildParties(client, target.accountId, (id) => id === target.guildId);
        forgetGuilds(client, (id) => id === target.guildId, target.accountId);
        refresh(true);
        return result;
      }
      // 上一段會籍的離會或失權回覆不能移除重新入會後的資料。
      const current = joinedAt();
      if (original && current && current !== original)
        throw new ApiError({ status: 0, detail: guildChanged });
      // 重驗時快取可能仍是原入會時間。舊操作不得取消正在確認下一次入會的清單。
      const checking = confirming();
      const change = accessChange?.(input, checking);
      if (change === 'lost' && target?.accountId) {
        if (original) retireMembership(client, target.accountId, target.guildId, original);
        if (checking) return result;
      }
      refresh(!!change, checking);
      return result;
    } catch (error) {
      rememberLimit(client, guildKeys.retry(), error);
      const changed = original && joinedAt() !== original;
      const checking = confirming();
      // 已收到成功狀態也可能在讀取回應本文時斷線，核對結果時仍須沿用原請求的鍵。
      if (!(error instanceof ApiError)) {
        if (!changed && !checking) refresh();
        throw error instanceof NetworkError ? error : new NetworkError(error);
      }
      if (changed) throw error;
      if (
        (error.status === 401 && error.code !== 'ACCESS_SESSION_REQUIRED') ||
        error.code === 'IDENTITY_ACCOUNT_BANNED'
      )
        notifySessionChanged();
      if (target?.accountId && original && error.code === 'GUILD_NOT_FOUND') {
        retireMembership(client, target.accountId, target.guildId, original);
        refresh(true, checking);
        throw error;
      }
      if (target?.accountId && original && error.code === 'GUILD_FORBIDDEN') {
        void recheckGuildAccess(client, target.guildId, target.accountId);
        if (!checking) void restartQueries(client, { queryKey: guildKeys.mine() });
        throw error;
      }
      if (checking) throw error;
      if (
        [403, 404, 409].includes(error.status) ||
        error.status >= 500 ||
        error.code === 'GUILD_PASSWORD_REQUIRED'
      )
        refresh(error.status === 403 || error.code === 'GUILD_NOT_FOUND');
      throw error;
    }
  });
}

export function useCreateGuild() {
  return useGuildWrite(createGuild);
}

export function useUpdateGuild(guildId: string, accountId: string) {
  return useGuildWrite(
    ({ body, key }: { body: UpdateGuild; key: string }) => updateGuild(guildId, body, key),
    { guildId, accountId },
  );
}

export function useDisbandGuild(guildId: string, accountId: string, onDisbanded: () => void) {
  return useGuildWrite(({ key }: { key: string }) => disbandGuild(guildId, key), {
    guildId,
    accountId,
    onDisbanded,
  });
}

async function applyAction(guildId: string, action: GuildAction, key: string) {
  switch (action.kind) {
    case 'announcement': {
      const change = action.change;
      if (change.operation === 'create') return createAnnouncement(guildId, change.body, key);
      if (change.operation === 'delete')
        return deleteAnnouncement(guildId, change.announcementId, key);
      return updateAnnouncement(guildId, change.announcementId, change.body, key);
    }
    case 'join':
      return joinGuild(guildId, action.body, key);
    case 'review':
      return reviewJoinRequest(guildId, action.requestId, action.body, key);
    case 'role':
      return changeGuildRole(guildId, action.accountId, action.role, key);
    case 'kick':
      return kickGuildMember(guildId, action.accountId, key);
    case 'transfer':
      return transferGuild(guildId, action.accountId, key);
    case 'leave':
      return leaveGuild(guildId, key);
  }
}

export function useGuildOperation(
  guildId: string,
  accountId: string | null,
  onLeft?: (checking: boolean) => void,
) {
  const write = useMemberWrite();
  const keyed = useIntentKey();
  const confirmed = useGuildWriteAccess(guildId, accountId);
  const owner = useRef<{ accountId: string | null; guildId: string } | null>(null);
  useLayoutEffect(() => {
    owner.current = { accountId, guildId };
    return () => {
      owner.current = null;
    };
  }, [accountId, guildId]);
  const send = useGuildWrite(
    ({ action, key }: { action: GuildAction; key: string; left: typeof onLeft }) =>
      applyAction(guildId, action, key),
    { guildId, accountId },
    ({ action, left }, checking) => {
      if (action.kind !== 'leave') return action.kind === 'transfer' ? 'role' : undefined;
      left?.(checking);
      return 'lost';
    },
    ({ action }) => {
      if (action.kind === 'announcement') return [guildKeys.announcements(guildId)];
      if (action.kind === 'role') return memberRoleQueries(guildId);
      return undefined;
    },
  );
  return async (action: GuildAction, intent: string, canSend?: () => boolean) => {
    if (!accountId) throw new ApiError({ status: 0, detail: '請先登入會員。' });
    const current = owner.current;
    return write(accountId, () => {
      if (
        current?.accountId !== accountId ||
        current.guildId !== guildId ||
        owner.current !== current ||
        (action.kind !== 'join' && !confirmed()) ||
        (canSend && !canSend())
      )
        throw new ApiError({ status: 0, detail: guildChanged });
      return keyed(JSON.stringify([guildId, accountId, action.kind, intent]), (key) =>
        send({ action, key, left: onLeft }),
      );
    });
  };
}
