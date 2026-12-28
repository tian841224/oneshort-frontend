import {
  type InfiniteData,
  type Query,
  type QueryKey,
  useInfiniteQuery,
} from '@tanstack/react-query';
import { useState } from 'react';
import { canRead } from './retry';

interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

function flatten<T>({ pages }: InfiniteData<Page<T>>) {
  return pages.flatMap(({ items }) => items);
}

/**
 * 以游標分頁的列表，data 是目前已讀取的所有項目。游標原樣帶回後端，不解析內容。
 * nextPageFailed 表示目前的錯誤來自下一頁，不影響已讀取的項目。
 */
export function usePages<T>(
  queryKey: QueryKey,
  read: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<T>>,
  options: { gcTime?: number; enabled?: (query: Pick<Query, 'state'>) => boolean } = {},
) {
  const list = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => read(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ next_cursor }) => next_cursor ?? undefined,
    select: flatten<T>,
    enabled: canRead,
    ...options,
  });
  // 列表重讀期間會保留先前的錯誤，但 isFetchNextPageError 變回 false，因此記住下一頁的錯誤來比對。
  const [nextPageError, setNextPageError] = useState<Error | null>(null);
  if (list.isFetchNextPageError && list.error !== nextPageError) setNextPageError(list.error);
  return { ...list, nextPageFailed: list.isError && list.error === nextPageError };
}
