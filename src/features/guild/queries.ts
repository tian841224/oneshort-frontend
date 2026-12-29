import {
  skipToken,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  canRead,
  NetworkError,
  notifySessionChanged,
  rememberLimit,
  restartQueries,
  retryDeadline,
  useIntentKey,
  usePages,
  useRetryAt,
  useRetrySeconds,
  useSecretMutation,
  ApiError,
} from '../../shared/api';
import { useConfirmAccount, useMemberWrite } from '../identity';
import { orderedMembers } from './rules';
import {
  changeGuildRole,
  createGuild,
  disbandGuild,
  getGuild,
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
  updateGuild,
  type GuildAction,
  type GuildDetail,
  type GuildFilters,
  type MyGuild,
  type UpdateGuild,
} from './api';

export const guildKeys = {
  lists: () => ['guild', 'list'] as const,
  mine: () => ['guild', 'mine'] as const,
  detail: (id: string) => ['guild', 'detail', id] as const,
  members: (id: string) => ['guild', 'members', id] as const,
  requests: (id: string) => ['guild', 'requests', id] as const,
  retry: () => ['guild', 'write-retry-at'] as const,
};

/** 不等下一次推播。先撤下舊職務與受限清單，確認會籍後才可繼續讀取。 */
export function recheckGuildAccess(client: QueryClient, guildId: string) {
  const detail = guildKeys.detail(guildId);
  for (const queryKey of [guildKeys.requests(guildId), guildKeys.members(guildId), detail]) {
    void client.cancelQueries({ queryKey });
    // 保留觀察者掛載前的更新次數與限流資訊，避免把接下來的新資料誤判成舊快取。
    for (const query of client.getQueryCache().findAll({ queryKey }))
      query.setState({ data: undefined, dataUpdatedAt: 0, status: 'pending' });
  }
  void client.invalidateQueries({ queryKey: detail });
}

export function useGuilds(filters: GuildFilters) {
  return usePages([...guildKeys.lists(), filters], (cursor, signal) =>
    getGuilds(filters, cursor, signal),
  );
}

/** 讀取會籍後，確認共用 Cookie 和其他分頁觸發的身分重讀都對應這位會員。 */
function useConfirmGuildAccount() {
  const confirm = useConfirmAccount();
  return (accountId: string) => confirm(accountId, true);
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

export function useMyGuilds(accountId: string | undefined) {
  const confirm = useConfirmAccount();
  const checkOwner = useConfirmGuildAccount();
  return useGuildRead<MyGuild[]>([...guildKeys.mine(), accountId], !!accountId, async (signal) => {
    if (!accountId) throw new Error('尚未確認會員身分');
    await confirm(accountId);
    const items = await getMyGuilds(signal);
    await checkOwner(accountId);
    return items;
  });
}

/** 詳情含本人職務。跨分頁換帳號時，不能將新身分的權限存到前一個帳號。 */
export function useGuild(guildId: string, accountId: string | null | undefined) {
  const checkOwner = useConfirmGuildAccount();
  return useGuildRead<GuildDetail>(
    [...guildKeys.detail(guildId), accountId === undefined ? 'unknown' : accountId],
    accountId !== undefined,
    async (signal) => {
      const guild = await getGuild(guildId, signal);
      if (!accountId) return { ...guild, my_role: null };
      await checkOwner(accountId);
      return guild;
    },
  );
}

export function useGuildLimits() {
  return useRetrySeconds(useRetryAt(guildKeys.retry()));
}

/** 頁面暫時無法核對會籍時保留表單的擁有者，僅用於維持草稿，不能做為存取依據。 */
export function useGuildFormOwner(
  guild: GuildDetail | undefined,
  account: string | null | undefined,
) {
  const [owner, setOwner] = useState<{ guild: GuildDetail; account: string }>();
  if (account !== undefined && owner && owner.account !== account) {
    setOwner(undefined);
    return;
  }
  if (guild && account && (owner?.guild !== guild || owner.account !== account)) {
    setOwner({ guild, account });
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
  const key = [...queryKey, accountId];
  const { limit, enabled, read } = useReadLimit(key);
  const result = usePages<T>(
    key,
    (cursor, signal) =>
      read(async () => {
        if (!accountId) throw new Error('尚未確認會員身分');
        await confirm(accountId);
        signal.throwIfAborted();
        try {
          const page = await fetchPage(guildId, cursor, signal);
          signal.throwIfAborted();
          await confirm(accountId, true);
          return page;
        } catch (error) {
          if (
            !signal.aborted &&
            error instanceof ApiError &&
            [401, 403, 404].includes(error.status)
          ) {
            // 回應本文中斷時，共用層無法辨認登入逾時的錯誤碼。
            if (error.status === 401 && error.code !== 'ACCESS_SESSION_REQUIRED')
              notifySessionChanged();
            recheckGuildAccess(client, guildId);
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
  guildId?: string,
  losesAccess?: (input: Input, error?: ApiError) => boolean,
) {
  const client = useQueryClient();
  return useSecretMutation(async (input: Input) => {
    function refresh(revoke = false) {
      void restartQueries(client, { queryKey: guildKeys.mine() });
      void restartQueries(client, { queryKey: guildKeys.lists() });
      if (guildId) {
        if (revoke) {
          recheckGuildAccess(client, guildId);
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
      refresh(losesAccess?.(input));
      return result;
    } catch (error) {
      rememberLimit(client, guildKeys.retry(), error);
      // 已收到成功狀態也可能在讀取回應本文時斷線，核對結果時仍須沿用原請求的鍵。
      if (!(error instanceof ApiError)) {
        refresh();
        throw error instanceof NetworkError ? error : new NetworkError(error);
      }
      if (error.status === 401 && error.code !== 'ACCESS_SESSION_REQUIRED') notifySessionChanged();
      if (
        [403, 404, 409].includes(error.status) ||
        error.status >= 500 ||
        error.code === 'GUILD_PASSWORD_REQUIRED'
      )
        refresh(losesAccess?.(input, error));
      throw error;
    }
  });
}

export function useCreateGuild() {
  return useGuildWrite(createGuild);
}

export function useUpdateGuild(guildId: string) {
  return useGuildWrite(
    ({ body, key }: { body: UpdateGuild; key: string }) => updateGuild(guildId, body, key),
    guildId,
  );
}

export function useDisbandGuild(guildId: string) {
  return useGuildWrite(({ key }: { key: string }) => disbandGuild(guildId, key), guildId);
}

async function applyAction(guildId: string, action: GuildAction, key: string) {
  switch (action.kind) {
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

export function useGuildOperation(guildId: string, accountId: string | null) {
  const write = useMemberWrite();
  const keyed = useIntentKey();
  const owner = useRef<{ accountId: string | null; guildId: string } | null>(null);
  useLayoutEffect(() => {
    owner.current = { accountId, guildId };
    return () => {
      owner.current = null;
    };
  }, [accountId, guildId]);
  const send = useGuildWrite(
    ({ action, key }: { action: GuildAction; key: string }) => applyAction(guildId, action, key),
    guildId,
    ({ action }, error) =>
      error
        ? error.status === 403 || error.code === 'GUILD_NOT_FOUND'
        : action.kind === 'transfer' || action.kind === 'leave',
  );
  return async (action: GuildAction, intent: string, canSend?: () => boolean) => {
    if (!accountId) throw new ApiError({ status: 0, detail: '請先登入會員。' });
    const current = owner.current;
    return write(accountId, () => {
      if (
        current?.accountId !== accountId ||
        current.guildId !== guildId ||
        owner.current !== current ||
        (canSend && !canSend())
      )
        throw new ApiError({ status: 0, detail: '公會資料已變更，請重新確認。' });
      return keyed(JSON.stringify([guildId, accountId, action.kind, intent]), (key) =>
        send({ action, key }),
      );
    });
  };
}
