import {
  type Query,
  type QueryClient,
  skipToken,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';
import {
  ApiError,
  isSessionEventPending,
  notifySessionChanged,
  onSessionEvent,
  type SessionListener,
} from '../../shared/api';
import { createGuest, getMe } from './api';

type Me = Awaited<ReturnType<typeof getMe>>;

const identityKeys = {
  me: () => ['identity', 'me'] as const,
  createGuest: () => ['identity', 'create-guest'] as const,
  guestRetryAt: () => ['identity', 'guest-retry-at'] as const,
};

export function retryDeadline(error: unknown, receivedAt: number) {
  return error instanceof ApiError && error.status === 429 && error.retryAfterSeconds
    ? receivedAt + error.retryAfterSeconds * 1000
    : 0;
}

function canReadMe({ state }: Pick<Query, 'state'>) {
  return Date.now() >= retryDeadline(state.error, state.errorUpdatedAt);
}

function resetMe(client: QueryClient) {
  const filter = { queryKey: identityKeys.me(), exact: true };
  const cached = client.getQueryCache().find(filter);
  if (cached && !canReadMe(cached)) {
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
    enabled: canReadMe,
    queryFn: ({ signal }) => getMe(signal),
  });
}

function getMeState(client: QueryClient) {
  const state = client.getQueryState<Me>(identityKeys.me());
  // 身分事件合併期間，快取和此時抵達的查詢結果都可能仍屬於前一個帳號。
  const ready =
    state?.status === 'success' && state.fetchStatus === 'idle' && !isSessionEventPending();
  return { data: state?.data, ready };
}

export function useReadMeState() {
  const client = useQueryClient();
  return () => getMeState(client);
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
      if (error.status === 429 && error.retryAfterSeconds) {
        client.setQueryData(
          identityKeys.guestRetryAt(),
          Date.now() + error.retryAfterSeconds * 1000,
        );
      }
    },
  });
}

export function useGuestWriteState() {
  // 關閉表單不會解除後端限流。只保留本分頁最早能重送的時間，不保存表單內容。
  const { data: retryAt = 0 } = useQuery<number>({
    queryKey: identityKeys.guestRetryAt(),
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const pending = useIsMutating({ mutationKey: identityKeys.createGuest() });
  return { retryAt, pending: pending > 0 };
}

export function useSessionSync(onReset: SessionListener, onRead?: (me: Me) => void) {
  const client = useQueryClient();
  const reset = useEffectEvent(onReset);
  const read = useEffectEvent(() => {
    const { data, ready } = getMeState(client);
    if (ready && data !== undefined) onRead?.(data);
  });
  useEffect(() => {
    const filter = { queryKey: identityKeys.me(), exact: true };
    const unsubscribe = onSessionEvent((reason) => {
      // 重新確認期間不得讓其他功能沿用上個帳號的資料。
      resetMe(client);
      reset(reason);
    });
    const cache = client.getQueryCache();
    const stop = cache.subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'success' &&
        event.query === cache.find(filter)
      ) {
        read();
      }
    });
    return () => {
      unsubscribe();
      stop();
    };
  }, [client]);
}
