import { skipToken, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import {
  canRead,
  NetworkError,
  rememberLimit,
  restartQueries,
  retryDeadline,
  usePages,
  useRetryAt,
  useRetrySeconds,
  useSecretMutation,
  ApiError,
} from '../../shared/api';
import { useConfirmAccount } from '../identity';
import {
  createGuild,
  disbandGuild,
  getGuild,
  getGuilds,
  getMyGuilds,
  readIcon,
  updateGuild,
  type GuildDetail,
  type GuildFilters,
  type MyGuild,
  type UpdateGuild,
} from './api';

export const guildKeys = {
  lists: () => ['guild', 'list'] as const,
  mine: () => ['guild', 'mine'] as const,
  detail: (id: string) => ['guild', 'detail', id] as const,
  retry: () => ['guild', 'write-retry-at'] as const,
};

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
function useGuildRead<T>(
  queryKey: QueryKey,
  enabled: boolean,
  read: (signal: AbortSignal) => Promise<T>,
) {
  const client = useQueryClient();
  const limitKey = ['guild-read-limit', ...queryKey];
  const { data: limit } = useQuery<{ error: ApiError; errorUpdatedAt: number }>({
    queryKey: limitKey,
    queryFn: skipToken,
    gcTime:
      (client.getQueryData<{ error: ApiError }>(limitKey)?.error.retryAfterSeconds ?? 0) * 1000,
  });
  const result = useQuery<T>({
    queryKey,
    gcTime: 0,
    enabled: (query) =>
      enabled &&
      canRead(query) &&
      (!limit || Date.now() >= retryDeadline(limit.error, limit.errorUpdatedAt)),
    queryFn: async ({ signal }) => {
      try {
        return await read(signal);
      } catch (error) {
        if (error instanceof ApiError && retryDeadline(error, 0)) {
          client.setQueryData(limitKey, { error, errorUpdatedAt: Date.now() });
        }
        throw error;
      }
    },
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

function useGuildWrite<Input, Result>(send: (input: Input) => Promise<Result>, guildId?: string) {
  const client = useQueryClient();
  return useSecretMutation(async (input: Input) => {
    function refresh() {
      void restartQueries(client, { queryKey: guildKeys.mine() });
      void restartQueries(client, { queryKey: guildKeys.lists() });
      if (guildId) void restartQueries(client, { queryKey: guildKeys.detail(guildId) });
    }
    try {
      const result = await send(input);
      refresh();
      return result;
    } catch (error) {
      rememberLimit(client, guildKeys.retry(), error);
      // 已收到成功狀態也可能在讀取回應本文時斷線，核對結果時仍須沿用原請求的鍵。
      if (!(error instanceof ApiError)) {
        refresh();
        throw error instanceof NetworkError ? error : new NetworkError(error);
      }
      if ([403, 404, 409].includes(error.status) || error.status >= 500) refresh();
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
