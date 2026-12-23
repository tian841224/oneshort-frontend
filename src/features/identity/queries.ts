import {
  type Query,
  type QueryClient,
  queryOptions,
  skipToken,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';
import {
  ApiError,
  isSessionEventPending,
  keepsIdempotencyKey,
  notifySessionChanged,
  onSessionEvent,
  type SessionListener,
  useIdempotencyKey,
} from '../../shared/api';
import {
  completeDiscordLogin,
  createCharacter,
  createGuest,
  getCharacters,
  getDiscordAuthorizeUrl,
  getMe,
  getQuickStatus,
  logout,
  quickLogin,
  updateCharacter,
  upgradeWithDiscord,
} from './api';

type Me = Awaited<ReturnType<typeof getMe>>;

const identityKeys = {
  me: () => ['identity', 'me'] as const,
  allCharacters: () => ['identity', 'characters'] as const,
  characters: (account: string) => [...identityKeys.allCharacters(), account] as const,
  characterRecovery: (account: string) => ['identity', 'character-recovery', account] as const,
  characterRetryAt: () => ['identity', 'character-retry-at'] as const,
  createCharacter: () => ['identity', 'create-character'] as const,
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

export function retryDeadline(error: unknown, receivedAt: number) {
  return error instanceof ApiError && error.status === 429 && error.retryAfterSeconds
    ? receivedAt + error.retryAfterSeconds * 1000
    : 0;
}

function canRead({ state }: Pick<Query, 'state'>) {
  return Date.now() >= retryDeadline(state.error, state.errorUpdatedAt);
}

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

export function useMe() {
  return useQuery({
    queryKey: identityKeys.me(),
    gcTime: Infinity,
    enabled: canRead,
    queryFn: ({ signal }) => getMe(signal),
  });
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

function rememberLimit(client: QueryClient, queryKey: readonly string[], error: unknown) {
  const deadline = retryDeadline(error, Date.now());
  if (deadline) client.setQueryData<number>(queryKey, (at = 0) => Math.max(at, deadline));
}

function useRetryAt(queryKey: readonly string[]) {
  const { data = 0 } = useQuery<number>({ queryKey, queryFn: skipToken, gcTime: Infinity });
  return data;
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

/** PIN、授權碼與角色代碼不放進 mutation variables。離線時直接失敗，不等到重連後才送出。 */
function useSecretMutation<Body, Result>(
  send: (body: Body) => Promise<Result>,
  mutationKey?: readonly string[],
) {
  const draft = useRef<Body | null>(null);
  const { mutateAsync, reset } = useMutation({
    ...(mutationKey && { mutationKey }),
    gcTime: 0,
    networkMode: 'always',
    mutationFn: () => {
      const body = draft.current;
      draft.current = null;
      if (!body) throw new Error('缺少要送出的資料');
      return send(body);
    },
  });
  return async (body: Body) => {
    draft.current = body;
    try {
      return await mutateAsync();
    } finally {
      draft.current = null;
      reset();
    }
  };
}

export function useDiscordAuthorize() {
  const client = useQueryClient();
  const retryAt = useRetryAt(identityKeys.discordRetryAt());
  const { mutateAsync } = useMutation({
    networkMode: 'always',
    mutationFn: getDiscordAuthorizeUrl,
    onError: (error) => {
      rememberLimit(client, identityKeys.discordRetryAt(), error);
    },
  });
  return { authorize: () => mutateAsync(), retryAt };
}

export function useDiscordCallback() {
  const client = useQueryClient();
  const send = useSecretMutation(completeDiscordLogin);
  return async (body: Parameters<typeof completeDiscordLogin>[0]) => {
    try {
      return await send(body);
    } catch (error) {
      rememberLimit(client, identityKeys.discordRetryAt(), error);
      throw error;
    }
  };
}

export function useDiscordUpgrade() {
  const client = useQueryClient();
  const retryAt = useRetryAt(identityKeys.discordRetryAt());
  const send = useSecretMutation(upgradeWithDiscord);
  const upgrade = async (body: Parameters<typeof upgradeWithDiscord>[0]) => {
    try {
      return await send(body);
    } catch (error) {
      rememberLimit(client, identityKeys.discordRetryAt(), error);
      throw error;
    }
  };
  return { upgrade, retryAt };
}

type QuickRequest = Parameters<typeof quickLogin>[0];

export function useQuickAuth() {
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
        return await send(body);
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

function pendingIdentityRead(client: QueryClient) {
  // 全站重新整理可能在選好要更新的清單後才開始重讀身分。只等這次查詢，失敗由身分流程處理。
  const query = client.getQueryCache().find({
    queryKey: identityKeys.me(),
    exact: true,
    fetchStatus: 'fetching',
  });
  return query?.promise?.catch(() => undefined);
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
      if (
        error &&
        (!(error instanceof ApiError) ||
          error.status >= 500 ||
          error.code === 'IDEMPOTENCY_KEY_MISMATCH' ||
          error.code === 'REQUEST_IN_PROGRESS')
      ) {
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

export function useUpdateCharacter(id: string) {
  const client = useQueryClient();
  const { key, settle } = useIdempotencyKey();
  const retryAt = useRetryAt(identityKeys.editRetryAt());
  const mutation = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (body: Parameters<typeof updateCharacter>[1]) => updateCharacter(id, body, key),
    onSuccess: ({ name, job_class_id, level, updated_at }) => {
      // 先寫入儲存結果，畫面不必等重讀。目前角色已換成別的角色時不能覆寫。
      client.setQueryData<Me>(identityKeys.me(), (me) =>
        me?.character?.id === id
          ? { ...me, character: { ...me.character, name, job_class_id, level, updated_at } }
          : me,
      );
      void client.invalidateQueries({ queryKey: identityKeys.me() });
    },
    onSettled: (_, error) => {
      settle(error ?? undefined);
      rememberLimit(client, identityKeys.editRetryAt(), error);
    },
  });
  return { mutation, retryAt };
}

export function useRefreshCharacters() {
  const client = useQueryClient();
  return (account: string) => {
    void client.invalidateQueries({ queryKey: identityKeys.characters(account) });
    void client.invalidateQueries({ queryKey: identityKeys.me() });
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
    const unsubscribe = onSessionEvent((reason) => {
      // 重新確認期間不得讓其他功能沿用上個帳號的資料。
      client.removeQueries({ queryKey: identityKeys.allCharacters() });
      resetMe(client);
      reset(reason);
    });
    const cache = client.getQueryCache();
    const stop = cache.subscribe((event) => {
      if (event.type !== 'updated' || event.query !== cache.find(filter)) return;
      if (event.action.type === 'success') read();
      if (event.action.type === 'error') fail();
    });
    return () => {
      unsubscribe();
      stop();
    };
  }, [client]);
}
