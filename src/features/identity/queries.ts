import {
  focusManager,
  type QueryClient,
  queryOptions,
  skipToken,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';
import { reconnectRealtime } from '../../shared/realtime';
import {
  ApiError,
  canRead,
  isSessionEventPending,
  keepsIdempotencyKey,
  notifySessionChanged,
  onSessionEvent,
  rememberLimit,
  restartQueries,
  retryDeadline,
  type SessionListener,
  sessionEventSettled,
  useIdempotencyKey,
  useRetryAt,
  useSecretMutation,
  withSessionLock,
} from '../../shared/api';
import {
  createCharacter,
  createGuest,
  deleteCharacter,
  getCharacters,
  getDiscordAuthorizeUrl,
  getMe,
  getQuickStatus,
  logout,
  quickLogin,
  switchCharacter,
  unlinkDiscord,
  updateCharacter,
  updatePin,
} from './api';
import { isDeletedRole, otherRoles } from './rules';

type Me = Awaited<ReturnType<typeof getMe>>;
type Role = Awaited<ReturnType<typeof getCharacters>>[number];

export const identityKeys = {
  me: () => ['identity', 'me'] as const,
  allCharacters: () => ['identity', 'characters'] as const,
  characters: (account: string) => [...identityKeys.allCharacters(), account] as const,
  characterRecovery: (account: string) => ['identity', 'character-recovery', account] as const,
  characterRetryAt: () => ['identity', 'character-retry-at'] as const,
  createCharacter: () => ['identity', 'create-character'] as const,
  switchCharacter: () => ['identity', 'switch-character'] as const,
  discordRetryAt: () => ['identity', 'discord-retry-at'] as const,
  editRetryAt: () => ['identity', 'edit-retry-at'] as const,
  createGuest: () => ['identity', 'create-guest'] as const,
  guestRetryAt: () => ['identity', 'guest-retry-at'] as const,
  quickStatus: (accountName: string, scope: string) =>
    ['identity', 'quick-status', scope, accountName] as const,
  quick: () => ['identity', 'quick-login'] as const,
  statusRetryAt: () => ['identity', 'status-retry-at'] as const,
  quickRetryAt: () => ['identity', 'quick-retry-at'] as const,
};

function resetMe(client: QueryClient) {
  const filter = { queryKey: identityKeys.me(), exact: true };
  const cached = client.getQueryCache().find(filter);
  if (cached && !canRead(cached)) {
    // resetQueries 會清除限流起點。這時只清除前一個身分，保留 429 和原本的倒數。
    cached.setState({ data: undefined, dataUpdatedAt: 0 });
    return;
  }
  void client.resetQueries(filter);
}

const meOptions = queryOptions({
  queryKey: identityKeys.me(),
  gcTime: Infinity,
  queryFn: ({ signal }) => getMe(signal),
});

export function useMe() {
  return useQuery({ ...meOptions, enabled: canRead });
}

/** 背景讀取失敗後，自動重試時可能仍有上次的資料與成功狀態。 */
export function confirmedMe(me: ReturnType<typeof useMe>) {
  return me.isSuccess && !me.failureCount ? me.data : undefined;
}

/** undefined 表示待核對，null 才表示不是會員。 */
export function memberAccount(me: ReturnType<typeof useMe>) {
  const current = confirmedMe(me);
  if (current === undefined) return undefined;
  return current?.account.kind === 'MEMBER' ? current.account.id : null;
}

function getMeState(client: QueryClient) {
  const state = client.getQueryState<Me>(identityKeys.me());
  // 身分事件合併期間，快取和此時抵達的查詢結果都可能仍屬於前一個帳號。
  const ready =
    state?.status === 'success' && state.fetchStatus === 'idle' && !isSessionEventPending();
  const limited = state !== undefined && !canRead({ state });
  return { data: state?.data, ready, limited };
}

export function useReadMeState() {
  const client = useQueryClient();
  return () => getMeState(client);
}

/** 身分重讀可能在兩次渲染之間開始又結束，重送計時器必須同步收到狀態變化。 */
export function observeMe(client: QueryClient, notify: (action: string) => void) {
  const cache = client.getQueryCache();
  const filter = { queryKey: identityKeys.me(), exact: true };
  return cache.subscribe((event) => {
    if (event.type === 'updated' && event.query === cache.find(filter)) notify(event.action.type);
  });
}

export function useCreateGuest() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: identityKeys.createGuest(),
    mutationFn: createGuest,
    onError(error) {
      if (!(error instanceof ApiError)) return;
      if (error.code === 'IDENTITY_ALREADY_AUTHENTICATED') {
        // 和跨分頁變更走同一個重讀流程，保留接續操作所需的身分比對依據。
        notifySessionChanged();
      }
      rememberLimit(client, identityKeys.guestRetryAt(), error);
    },
  });
}

export function useGuestWriteState() {
  // 關閉表單不會解除後端限流。只保留本分頁最早能重送的時間，不保存表單內容。
  const retryAt = useRetryAt(identityKeys.guestRetryAt());
  const pending = useIsMutating({ mutationKey: identityKeys.createGuest() });
  return { retryAt, pending: pending > 0 };
}

export function useDiscordAuthorize(intent: Parameters<typeof getDiscordAuthorizeUrl>[0]) {
  const client = useQueryClient();
  const retryAt = useRetryAt(identityKeys.discordRetryAt());
  const { mutateAsync } = useMutation({
    networkMode: 'always',
    mutationFn: () => getDiscordAuthorizeUrl(intent),
    onError: (error) => {
      rememberLimit(client, identityKeys.discordRetryAt(), error);
    },
  });
  return { authorize: () => mutateAsync(), retryAt };
}

/** 後端拒絕綁定或解除時，已登出遭封禁的帳號，但回應不會通知身分變更。 */
export function notifyBanned(error: unknown) {
  if (error instanceof ApiError && error.code === 'IDENTITY_ACCOUNT_BANNED') notifySessionChanged();
}

export function useUnlinkDiscord(account: string) {
  const client = useQueryClient();
  const { key, settle } = useIdempotencyKey();
  const retryAt = useRoleRetryAt();
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      try {
        await unlinkDiscord(key);
      } catch (error) {
        const actual = isUncertain(error) ? await readActual() : null;
        if (actual?.account.id !== account || actual.login_methods.discord) throw error;
      }
    },
    onSuccess: () => {
      saveMe(
        client,
        (me) => ({ ...me, login_methods: { ...me.login_methods, discord: false } }),
        account,
      );
    },
    onSettled: (_, error) => {
      settle(error ?? undefined);
      rememberLimit(client, identityKeys.editRetryAt(), error);
      notifyBanned(error);
      // 登入方式已在其他裝置變更。
      if (error instanceof ApiError && error.status === 409)
        void client.invalidateQueries({ queryKey: identityKeys.me() });
    },
  });
  return { mutation, retryAt };
}

type QuickRequest = Parameters<typeof quickLogin>[0];

export function useQuickAuth(guestId?: string) {
  const client = useQueryClient();
  const retryAt = useRetryAt(identityKeys.quickRetryAt());
  const statusRetryAt = useRetryAt(identityKeys.statusRetryAt());
  const send = useSecretMutation(quickLogin, identityKeys.quick());
  const pending = useIsMutating({ mutationKey: identityKeys.quick() }) > 0;
  return {
    retryAt,
    pending,
    statusRetryAt,
    limitStatus: (error: unknown) => {
      rememberLimit(client, identityKeys.statusRetryAt(), error);
    },
    status(accountName: string, scope: string) {
      return client.query({
        queryKey: identityKeys.quickStatus(accountName, scope),
        queryFn: ({ signal }) => getQuickStatus(accountName, signal),
        gcTime: 0,
        staleTime: 0,
        networkMode: 'always',
      });
    },
    async submit(body: QuickRequest) {
      try {
        return await withSessionLock(async () => {
          await verifySession(client, guestId, 'GUEST');
          return send(body);
        });
      } catch (error) {
        rememberLimit(client, identityKeys.quickRetryAt(), error);
        // 訪客失效後送出升級欄位會被視為格式錯誤，回應不一定有身分異動標頭。
        const upgrade = body.intent === 'register' && Boolean(body.player_code);
        if (
          error instanceof ApiError &&
          (error.code === 'IDENTITY_ALREADY_AUTHENTICATED' ||
            (upgrade && error.code === 'REQUEST_VALIDATION_FAILED'))
        ) {
          notifySessionChanged();
        }
        throw error;
      }
    },
  };
}

/** 成功後由回應標頭通知各分頁重讀身分。失敗時不重讀，保留目前身分與錯誤。 */
export function useLogout() {
  return useMutation({ networkMode: 'always', mutationFn: logout });
}

function confirmedMember(client: QueryClient, account: string) {
  const { data, ready } = getMeState(client);
  if (ready && data?.account.kind === 'MEMBER' && data.account.id === account) return data;
}

/** 等到身分沒有即將開始或進行中的重讀，不論成敗。失敗由身分流程處理。 */
export async function pendingIdentityRead(client: QueryClient) {
  // 全站重新整理可能在選好要更新的清單後才開始重讀身分。重讀也可能暫停，或被新的重讀取代。
  for (;;) {
    // 剛登入時通知還沒送達，直接比對帳號會把正常的讀取當成失敗，而且之後不一定會再讀一次。
    await sessionEventSettled();
    const query = client.getQueryCache().find({ queryKey: identityKeys.me(), exact: true });
    if (!query || query.state.fetchStatus === 'idle') return;
    await query.promise?.catch(() => undefined);
  }
}

async function verifySession(
  client: QueryClient,
  account: string | undefined,
  kind: 'MEMBER' | 'GUEST' = 'MEMBER',
  waitForReads = false,
) {
  function same(data: Me | undefined) {
    return account === undefined
      ? data === null
      : data?.account.id === account && data.account.kind === kind;
  }
  function matches() {
    const { data, ready } = getMeState(client);
    return ready && same(data);
  }
  // 只用共用查詢更新目前身分。持有跨分頁鎖時不能等候在背景暫停的自動重試。
  if (matches()) {
    const actual = await client
      .query({ ...meOptions, staleTime: 0, networkMode: 'always', retry: false })
      .catch(() => undefined);
    if (waitForReads && same(actual)) {
      // 多份清單同時完成時，下一次核對可能先於本次回應的處理開始。寫入持鎖期間不等候。
      do {
        await pendingIdentityRead(client);
      } while (client.getQueryState(identityKeys.me())?.fetchStatus === 'fetching');
    }
    if (same(actual) && matches()) return;
  }
  throw new ApiError({ status: 0, detail: '無法確認目前的帳號，請重新整理後再試。' });
}

// 會籍回應可能在寫入核對期間抵達。先讓寫入確認這次 /me 的結果，再由讀取另行核對。
const checkingWrite = new WeakMap<QueryClient, Promise<void>>();

function useVerifiedWrite(allowGuest: boolean) {
  const client = useQueryClient();
  return async <T>(account: string, write: () => Promise<T>) => {
    const retry = Symbol();
    for (;;) {
      await pendingIdentityRead(client);
      const result = await withSessionLock(async (): Promise<T | typeof retry> => {
        // 申請鎖期間可能又開始重讀。先釋放鎖再等，避免背景分頁擋住其他分頁登出。
        const state = client.getQueryState<Me>(identityKeys.me());
        if (state && state.fetchStatus !== 'idle') return retry;
        const kind = allowGuest ? state?.data?.account.kind : 'MEMBER';
        const check = verifySession(client, account, kind);
        checkingWrite.set(client, check);
        try {
          await check;
        } finally {
          checkingWrite.delete(client);
        }
        return write();
      });
      if (result !== retry) return result;
    }
  };
}

export function useMemberWrite() {
  return useVerifiedWrite(false);
}

/** 訪客也能操作的私人資料，同樣在跨分頁鎖內核對原帳號及身分類別。 */
export function useAccountWrite() {
  return useVerifiedWrite(true);
}

// 僅合併在核對請求發出前就已讀完的資料。之後到達的回應仍需重新核對 Cookie。
type AccountKind = 'MEMBER' | 'GUEST';
const queuedReads = new WeakMap<
  QueryClient,
  { account: string; kind: AccountKind; result: Promise<void> }
>();

async function verifyRead(client: QueryClient, account: string, kind?: AccountKind) {
  try {
    if (kind) {
      // 同一輪到達的回應會先後完成解析。等它們加入後才送出這一次會員核對。
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    } else {
      const queued = queuedReads.get(client);
      if (queued?.account === account) await queued.result;
    }
    do {
      await pendingIdentityRead(client);
      const check = checkingWrite.get(client);
      if (check) await check;
    } while (client.getQueryState(identityKeys.me())?.fetchStatus === 'fetching');
  } finally {
    // 寫入核對失敗也要釋放，讓同一會員恢復登入後能重新讀取。
    const queued = queuedReads.get(client);
    if (kind && queued?.account === account && queued.kind === kind) queuedReads.delete(client);
  }
  // 確認閒置後直接檢查，若在兩者之間再次讓出執行權，其他清單可能已開始下一次核對。
  if (kind) return verifySession(client, account, kind, true);
  const { data, ready } = getMeState(client);
  if (!ready || data?.account.id !== account) throw new Error('無法確認目前的帳號');
}

function confirmPrivateRead(client: QueryClient, account: string, kind: AccountKind) {
  const queued = queuedReads.get(client);
  if (queued?.account === account && queued.kind === kind) return queued.result;
  const result = verifyRead(client, account, kind);
  queuedReads.set(client, { account, kind, result });
  return result;
}

/** 重讀失敗後仍會留著先前的身分，必須確認最後一次成功且為同一帳號。 */
export function useConfirmAccount() {
  const client = useQueryClient();
  return (account: string, checkCookie = false) =>
    checkCookie
      ? confirmPrivateRead(client, account, getMeState(client).data?.account.kind ?? 'MEMBER')
      : verifyRead(client, account);
}

/** 讀取受限資料後，另外向後端核對目前 Cookie 仍屬於原會員。 */
export function useConfirmMember() {
  const client = useQueryClient();
  return (account: string) => confirmPrivateRead(client, account, 'MEMBER');
}

function ensureCharacterOwner(client: QueryClient, account: string, signal: AbortSignal) {
  if (signal.aborted || !confirmedMember(client, account)) throw new Error('尚未確認會員身分');
}

function characterOptions(account: string) {
  return queryOptions({
    queryKey: identityKeys.characters(account),
    queryFn: async ({ client, signal }) => {
      // 請求使用共用 Cookie。通知抵達後舊畫面還能按重試，已送出的回應也可能屬於下一位會員。
      await pendingIdentityRead(client);
      ensureCharacterOwner(client, account, signal);
      const roles = await getCharacters(signal);
      await pendingIdentityRead(client);
      ensureCharacterOwner(client, account, signal);
      return roles;
    },
    // 關閉再開啟仍沿用限流倒數。身分變更時一併清除這個帳號的清單。
    gcTime: Infinity,
  });
}

export function useCharacters(account: string) {
  const client = useQueryClient();
  return useQuery({
    ...characterOptions(account),
    // 回到前景或恢復連線時，會員身分和清單都可能自動重讀。先等身分確認，避免誤報清單錯誤。
    enabled: (query) => canRead(query) && Boolean(confirmedMember(client, account)),
  });
}

export type OwnCharacter = Pick<
  Role,
  'id' | 'name' | 'job_class_id' | 'level' | 'player_code' | 'is_active'
>;

/** 只有會員有清單，訪客的角色就是目前角色。 */
function useOwnList() {
  const identity = useMe();
  const { isFetching, isSuccess } = identity;
  const me = confirmedMe(identity);
  const member = me?.account.kind === 'MEMBER';
  const list = useQuery({
    ...characterOptions(member ? me.account.id : ''),
    // 已讀到清單時維持啟用，避免每次核對同一會員都重讀。實際讀取前後仍會確認帳號。
    enabled: (query) =>
      member && isSuccess && (!isFetching || query.state.status === 'success') && canRead(query),
  });
  return { me, member, list };
}

/**
 * 本人的角色，目前角色在最前面，已刪除的在最後。已刪除的角色仍可能在隊伍的席位上，
 * 要讓使用者選擇時只取 is_active。會員的清單還沒讀到時為 undefined，讀取失敗時只有目前角色。
 */
export function useOwnCharacters(): OwnCharacter[] | undefined {
  const { me, member, list } = useOwnList();
  if (!me) return me === null ? [] : undefined;
  // 失敗後重讀時 isPending 會再次成立，改看是否讀過，避免結果反覆出現又消失。
  if (member && !list.isFetched) return undefined;
  const current = me.character && { ...me.character, is_active: true };
  const roles = member ? (list.data ?? []) : [];
  const deleted = roles.filter((role) => role.id !== current?.id && isDeletedRole(role));
  const others = [...otherRoles(roles, current?.id), ...deleted];
  return current ? [current, ...others] : others;
}

/** 是否已讀到本人的角色清單。還沒讀到或讀取失敗時，不在 useOwnCharacters 的角色也可能是本人的。 */
export function useKnowsOwnCharacters() {
  const { me, member, list } = useOwnList();
  return me !== undefined && (!member || list.data !== undefined);
}

/** 沒收到結果、鍵值衝突或前一次還在處理時，寫入可能已經生效。 */
export function isUncertain(error: unknown) {
  return (
    !(error instanceof ApiError) ||
    error.status >= 500 ||
    error.code === 'IDEMPOTENCY_KEY_MISMATCH' ||
    error.code === 'REQUEST_IN_PROGRESS'
  );
}

interface CharacterRecovery {
  key: string | null;
  phase: 'checking' | 'blocked' | 'ready';
  retryAt: number;
}

async function verifyFirstCharacter(client: QueryClient, account: string, key: string | null) {
  const recovery = identityKeys.characterRecovery(account);
  const update = (phase: CharacterRecovery['phase'], retryAt = 0) =>
    client.setQueryData<CharacterRecovery>(recovery, { key, phase, retryAt });
  update('checking');
  let verified = false;
  let retryAt = 0;
  try {
    if (!navigator.onLine) return;
    // 寫入前已開始的背景查詢不能證明建角結果。先重讀會員，避免用下一個帳號核對原帳號的清單。
    const me = { queryKey: identityKeys.me(), exact: true };
    await client.invalidateQueries(me, { throwOnError: true });
    if (!confirmedMember(client, account)) return;
    const options = characterOptions(account);
    const list = client.getQueryCache().find({ queryKey: options.queryKey });
    if (list && !canRead(list)) {
      retryAt = retryDeadline(list.state.error, list.state.errorUpdatedAt);
      return;
    }
    const roles = await client.query(options);
    const current = confirmedMember(client, account);
    if (!current) return;
    if (current.character) {
      client.setQueryData(recovery, null);
      return;
    }
    if (roles.some((role) => role.is_active)) {
      await client.invalidateQueries(me, { throwOnError: true });
      return;
    }
    verified = true;
  } catch (error) {
    retryAt = retryDeadline(error, Date.now());
  } finally {
    if (client.getQueryData<CharacterRecovery>(recovery)?.phase === 'checking') {
      update(verified ? 'ready' : 'blocked', retryAt);
    }
  }
}

export function useCreateCharacter(account: string) {
  const client = useQueryClient();
  const { key, settle } = useIdempotencyKey();
  const retryAt = useRetryAt(identityKeys.characterRetryAt());
  // 建角結果不明時，關閉再開啟仍須沿用同一把鍵。只在分頁記憶體保留核對進度與鍵，不存表單。
  const recoveryKey = identityKeys.characterRecovery(account);
  const { data: recovery } = useQuery<CharacterRecovery | null>({
    queryKey: recoveryKey,
    queryFn: skipToken,
    gcTime: 24 * 60 * 60 * 1000,
  });
  const activeKey = recovery?.key ?? key;
  const mutation = useMutation({
    mutationKey: identityKeys.createCharacter(),
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (body: Parameters<typeof createCharacter>[0]) => createCharacter(body, activeKey),
    onSettled: (_, error) => {
      settle(error ?? undefined);
      rememberLimit(client, identityKeys.characterRetryAt(), error);
      const retained = keepsIdempotencyKey(error) ? activeKey : null;
      if (error && isUncertain(error)) {
        void verifyFirstCharacter(client, account, retained);
      } else {
        client.setQueryData<CharacterRecovery | null>(
          recoveryKey,
          retained ? { key: retained, phase: 'ready', retryAt: 0 } : null,
        );
      }
    },
  });
  const pending = useIsMutating({ mutationKey: identityKeys.createCharacter() }) > 0;
  return {
    mutation,
    pending,
    retryAt,
    checking: recovery?.phase === 'checking',
    blocked: recovery?.phase === 'blocked',
    verifyAt: recovery?.retryAt ?? 0,
    verify: () => {
      const state = client.getQueryData<CharacterRecovery>(recoveryKey);
      if (state?.phase === 'blocked' && Date.now() >= state.retryAt)
        void verifyFirstCharacter(client, account, state.key);
    },
  };
}

async function findCreated(
  client: QueryClient,
  account: string,
  code: string,
  known: readonly string[] | undefined,
) {
  const options = characterOptions(account);
  const list = client.getQueryCache().find({ queryKey: options.queryKey });
  if (!known || !navigator.onLine || (list && !canRead(list))) return false;
  try {
    const roles = await client.query({
      ...options,
      staleTime: 0,
      networkMode: 'always',
      retry: false,
    });
    return roles.some((role) => role.player_code === code && !known.includes(role.id));
  } catch {
    return false;
  }
}

/** 角色清單已有角色的會員再新增一個。帳號的第一個角色由 useCreateCharacter 建立並核對。 */
export function useAddCharacter(account: string) {
  const client = useQueryClient();
  const { key, settle } = useIdempotencyKey();
  const retryAt = useRetryAt(identityKeys.characterRetryAt());
  const mutation = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (body: Parameters<typeof createCharacter>[0]) => {
      const known = client
        .getQueryData<Role[]>(identityKeys.characters(account))
        ?.map((role) => role.id);
      try {
        await createCharacter(body, key);
      } catch (error) {
        // 角色代碼全站唯一，清單多出同代碼的角色就代表這次已經建立。
        if (!isUncertain(error) || !(await findCreated(client, account, body.player_code, known)))
          throw error;
      }
    },
    onSuccess: () => {
      void rereadIdentity(client);
    },
    onSettled: (_, error) => {
      settle(error ?? undefined);
      rememberLimit(client, identityKeys.characterRetryAt(), error);
    },
  });
  return { mutation, retryAt };
}

function currentCharacter(role: Role): NonNullable<NonNullable<Me>['character']> {
  const { id, name, player_code, job_class_id, level, icon_version, updated_at } = role;
  return { id, name, player_code, job_class_id, level, icon_version, updated_at };
}

/** 其他分頁切換角色時不會通知這個分頁，發現和後端不同時重讀。 */
export async function rereadIdentity(client: QueryClient) {
  // 清單要等會員身分確認後才能讀取。兩個一起重讀時，清單會因身分尚未確認而失敗。
  await client.invalidateQueries({ queryKey: identityKeys.me() });
  await restartQueries(client, { queryKey: identityKeys.allCharacters() });
}

/** 先寫入後端回傳的角色，畫面不必等重讀。目前角色已換成別的角色時不能覆寫。 */
function saveRole(client: QueryClient, saved: Role) {
  client.setQueryData<Me>(identityKeys.me(), (me) =>
    me?.character?.id === saved.id
      ? { ...me, character: saved.is_active ? currentCharacter(saved) : null }
      : me,
  );
  client.setQueriesData<Role[]>({ queryKey: identityKeys.allCharacters() }, (roles) =>
    roles?.map((role) => (role.id === saved.id ? saved : role)),
  );
  void rereadIdentity(client);
}

/** 角色已在其他裝置變更時重讀，畫面才會列出目前可用的操作。 */
function settleRole(client: QueryClient, error: unknown) {
  rememberLimit(client, identityKeys.editRetryAt(), error);
  if (error instanceof ApiError && (error.status === 404 || error.status === 409))
    void rereadIdentity(client);
}

/** 選單的操作不固定對象，冪等鍵由呼叫端依操作決定。 */
function useRoleMutation(
  send: (id: string, key: string) => Promise<Role>,
  onSuccess: (client: QueryClient, role: Role) => void,
  mutationKey?: readonly string[],
) {
  const client = useQueryClient();
  return useMutation({
    ...(mutationKey && { mutationKey }),
    networkMode: 'always',
    mutationFn: ({ id, key }: { id: string; key: string }) => send(id, key),
    onSuccess: (role) => {
      onSuccess(client, role);
    },
    onSettled: (_, error) => {
      settleRole(client, error);
      // 沒收到結果時可能已經生效，不重讀會把下一個操作誤認為由原角色執行。
      if (error && isUncertain(error)) void rereadIdentity(client);
    },
  });
}

export function useSwitchCharacter(account: string) {
  function select(client: QueryClient, selected: Role) {
    client.setQueryData<Me>(identityKeys.me(), (me) =>
      me?.account.id === account ? { ...me, character: currentCharacter(selected) } : me,
    );
    client.setQueryData<Role[]>(identityKeys.characters(account), (roles) =>
      roles?.map((role) => ({ ...role, is_primary: role.id === selected.id })),
    );
    void rereadIdentity(client);
  }
  return useRoleMutation(switchCharacter, select, identityKeys.switchCharacter());
}

/** 切換目前角色的請求還沒有結果。這段期間後端的目前角色可能和畫面不同。 */
export function useIsSwitchingCharacter() {
  return useIsMutating({ mutationKey: identityKeys.switchCharacter() }) > 0;
}

export function useEnableCharacter() {
  return useRoleMutation((id, key) => updateCharacter(id, { is_active: true }, key), saveRole);
}

export function useRoleRetryAt() {
  return useRetryAt(identityKeys.editRetryAt());
}

export function useDeleteCharacter(id: string) {
  const client = useQueryClient();
  const { key, settle } = useIdempotencyKey();
  return useMutation({
    networkMode: 'always',
    mutationFn: () => deleteCharacter(id, key),
    onSuccess: () => {
      client.setQueryData<Me>(identityKeys.me(), (me) =>
        me?.character?.id === id ? { ...me, character: null } : me,
      );
      // 已刪除的角色仍可能在隊伍中，因此標成已刪除而不移除，和清單重讀後的內容相同。
      client.setQueriesData<Role[]>({ queryKey: identityKeys.allCharacters() }, (roles) =>
        roles?.map((role) =>
          role.id === id
            ? { ...role, is_active: false, is_primary: false, player_code: null }
            : role,
        ),
      );
      void rereadIdentity(client);
    },
    onSettled: (_, error) => {
      settle(error ?? undefined);
      settleRole(client, error);
    },
  });
}

export function useUpdateCharacter(id: string) {
  const client = useQueryClient();
  const { key, settle } = useIdempotencyKey();
  const retryAt = useRoleRetryAt();
  const mutation = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (body: Parameters<typeof updateCharacter>[1]) => updateCharacter(id, body, key),
    onSuccess: (role) => {
      saveRole(client, role);
    },
    onSettled: (_, error) => {
      settle(error ?? undefined);
      settleRole(client, error);
    },
  });
  return { mutation, retryAt };
}

/** 沒收到寫入結果時確認實際狀態。不經查詢快取，讀取失敗時保留目前的畫面與輸入內容。 */
async function readActual() {
  try {
    return await getMe(new AbortController().signal);
  } catch {
    return null;
  }
}

/** 離開本站前確認後端目前登入的仍是這位會員。其他分頁可能剛換人，快取還來不及更新。 */
export async function confirmMember(account: string) {
  let me: Me;
  try {
    me = await getMe(new AbortController().signal);
  } catch {
    // 讀取失敗不代表換了人，保留目前的畫面說明無法前往。
    return false;
  }
  if (me?.account.kind === 'MEMBER' && me.account.id === account) return true;
  notifySessionChanged();
  return false;
}

/** 指定 account 時，身分已換成別的帳號就不寫入。 */
export function saveMe(client: QueryClient, change: (me: NonNullable<Me>) => Me, account?: string) {
  client.setQueryData<Me>(identityKeys.me(), (me) =>
    me && (!account || me.account.id === account) ? change(me) : me,
  );
  void client.invalidateQueries({ queryKey: identityKeys.me() });
}

/** PIN 錯誤次數與快速登入共用，兩邊共用同一個倒數。 */
export function useUpdatePin(account: string) {
  const client = useQueryClient();
  const write = useMemberWrite();
  const send = useSecretMutation(updatePin);
  const retryAt = Math.max(useRetryAt(identityKeys.quickRetryAt()), useRoleRetryAt());
  async function submit(body: Parameters<typeof updatePin>[0]) {
    try {
      await write(account, () => send(body));
    } catch (error) {
      const guessed = error instanceof ApiError && error.code === 'IDENTITY_TOO_MANY_ATTEMPTS';
      rememberLimit(
        client,
        guessed ? identityKeys.quickRetryAt() : identityKeys.editRetryAt(),
        error,
      );
      throw error;
    }
  }
  return {
    retryAt,
    change: (current_pin: string, pin: string) => submit({ current_pin, pin }),
    /** 第一次設定登入帳號和 PIN，不影響目前的登入。 */
    setUp: async (account_name: string, pin: string) => {
      try {
        await submit({ account_name, pin });
      } catch (error) {
        const actual = isUncertain(error) ? await readActual() : null;
        if (actual?.account.id !== account || actual.account.account_name !== account_name) {
          // 後端要求目前的 PIN 時，代表先前已設定過，選單須改為變更 PIN。
          if (error instanceof ApiError && error.code === 'IDENTITY_PIN_INVALID')
            void client.invalidateQueries({ queryKey: identityKeys.me() });
          throw error;
        }
      }
      saveMe(
        client,
        (me) => ({
          ...me,
          account: { ...me.account, account_name },
          login_methods: { ...me.login_methods, pin: true },
        }),
        account,
      );
    },
  };
}

export function useRefreshCharacters() {
  const client = useQueryClient();
  return () => {
    void rereadIdentity(client);
  };
}

export function useSessionSync(
  onReset: SessionListener,
  onRead?: (me: Me, ready: boolean) => void,
  onFailure?: () => void,
) {
  const client = useQueryClient();
  const reset = useEffectEvent(onReset);
  const fail = useEffectEvent(() => onFailure?.());
  const read = useEffectEvent(() => {
    const { data, ready } = getMeState(client);
    if (data === undefined) return;
    if (ready) {
      // 分頁可能沒收到身分通知。回到前景時也要移除前一位會員的角色清單。
      const owner = data?.account.kind === 'MEMBER' ? data.account.id : null;
      client.removeQueries({
        queryKey: identityKeys.allCharacters(),
        predicate: ({ queryKey }) => queryKey.at(-1) !== owner,
      });
    }
    onRead?.(data, ready);
  });
  useEffect(() => {
    const filter = { queryKey: identityKeys.me(), exact: true };
    let previous = getMeState(client).data;
    let unconfirmed = !!client.getQueryState(identityKeys.me())?.fetchFailureCount;
    // 連續切回分頁時，不能沿用上一次還在途中的身分回應來顯示新通知或會籍。
    const stopFocus = focusManager.subscribe((focused) => {
      if (!focused) return;
      const state = client.getQueryState(identityKeys.me());
      if (state?.fetchStatus !== 'fetching') return;
      // 尚無快取時 refetchQueries 會共用舊請求，連線也可能仍屬於先前的帳號。
      if (state.data === undefined) {
        unconfirmed = true;
        resetMe(client);
      } else void client.refetchQueries({ ...filter, type: 'active' });
    });
    const unsubscribe = onSessionEvent((reason) => {
      if (reason !== 'member-required') {
        previous = undefined;
        unconfirmed = getMeState(client).limited;
        // 重新確認期間不得讓其他功能沿用上個帳號的資料。
        client.removeQueries({ queryKey: identityKeys.allCharacters() });
        resetMe(client);
      }
      reset(reason);
    });
    const stop = observeMe(client, (action) => {
      if (action === 'success') {
        const current = getMeState(client).data;
        // 漏收其他分頁的通知時，舊連線仍屬於上個身分。只需重連，不再次重設剛確認的身分。
        if (
          current !== undefined &&
          (previous === undefined
            ? unconfirmed
            : previous?.account.id !== current?.account.id ||
              previous?.account.kind !== current?.account.kind)
        )
          reconnectRealtime();
        previous = current;
        unconfirmed = false;
        read();
      }
      // 自動重試成功時不會收到最終的 error，仍須核對尚未確認身分時建立的連線。
      if (action === 'failed' || action === 'error') unconfirmed = true;
      if (action === 'error') fail();
    });
    return () => {
      stopFocus();
      unsubscribe();
      stop();
    };
  }, [client]);
}
