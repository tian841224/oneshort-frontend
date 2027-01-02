import { useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { usePages } from '../../../shared/api';
import { ReadError } from '../../../shared/ui/read-error';
import type { GuildMember, GuildParty, PendingRequest } from '../api';
import { guildCopy } from '../copy';
import { sectionStyle, Unread } from './guild-card';

type Item = GuildMember | PendingRequest | GuildParty;

/** 公會的成員、入會申請或隊伍，捲動到最後時讀取下一頁。action 顯示在標題右側。 */
export function MemberList<T extends Item>({
  title,
  action,
  empty,
  query,
  children,
}: {
  title: string;
  action?: ReactNode;
  empty: string;
  query: Pick<
    ReturnType<typeof usePages<T>>,
    | 'data'
    | 'error'
    | 'errorUpdatedAt'
    | 'isError'
    | 'isFetching'
    | 'isFetchedAfterMount'
    | 'isFetchingNextPage'
    | 'nextPageFailed'
    | 'hasNextPage'
    | 'fetchStatus'
    | 'refetch'
    | 'fetchNextPage'
  >;
  children: (item: T) => ReactNode;
}) {
  const items: T[] = [];
  const seen = new Set<string>();
  for (const item of query.data ?? []) {
    const id = keyOf(item);
    if (seen.has(id)) continue;
    seen.add(id);
    items.push(item);
  }
  const unread =
    !query.isFetchedAfterMount || !query.data || (query.isError && !query.nextPageFailed);
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className={sectionStyle}>{title}</h3>
        {action}
      </div>
      {unread ? (
        query.isError ? (
          <ReadError query={query} onRetry={query.refetch} />
        ) : (
          <Unread query={query} />
        )
      ) : (
        <>
          {!items.length && !query.hasNextPage ? (
            <p className="rounded-lg bg-surface p-4 text-md">{empty}</p>
          ) : (
            <Rows
              title={title}
              items={items}
              hasMore={query.hasNextPage}
              loadMore={
                query.hasNextPage && !query.isFetching && !query.isError
                  ? query.fetchNextPage
                  : undefined
              }
            >
              {children}
            </Rows>
          )}
          {query.isFetchingNextPage && (
            <p role="status" className="py-4 text-center text-md text-muted">
              {guildCopy.loading}
            </p>
          )}
          {query.nextPageFailed && !query.isFetching && (
            <ReadError query={query} onRetry={query.fetchNextPage} />
          )}
        </>
      )}
    </section>
  );
}

function keyOf(item: Item) {
  return 'id' in item ? item.id : item.account_id;
}

function Rows<T extends Item>({
  title,
  items,
  hasMore,
  loadMore,
  children,
}: {
  title: string;
  items: T[];
  hasMore: boolean;
  loadMore: (() => Promise<unknown>) | undefined;
  children: (item: T) => ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [margin, setMargin] = useState(0);
  useEffect(() => {
    const node = list.current;
    const main = node?.closest('main');
    if (!node || !main) return;
    const observer = new ResizeObserver(() => {
      setMargin(
        node.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop,
      );
    });
    observer.observe(main);
    if (node.offsetParent) observer.observe(node.offsetParent);
    return () => {
      observer.disconnect();
    };
  }, []);
  // eslint-disable-next-line react-hooks/incompatible-library -- 只在本元件量測和顯示可見列。
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => list.current?.closest('main') ?? null,
    getItemKey: (index) => (items[index] ? keyOf(items[index]) : index),
    estimateSize: () => 100,
    scrollMargin: margin,
    gap: 10,
    overscan: 5,
  });
  const rows = virtualizer.getVirtualItems();
  const atEnd = !items.length || rows.at(-1)?.index === items.length - 1;
  const canLoad = !!loadMore;
  const more = useEffectEvent(() => void loadMore?.());
  useEffect(() => {
    if (atEnd && canLoad) more();
  }, [atEnd, canLoad, items.length]);
  return (
    <ul
      ref={list}
      aria-label={title}
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {rows.map(({ index, key, start }) => {
        const item = items[index];
        return (
          item && (
            <li
              key={key}
              data-index={index}
              ref={virtualizer.measureElement}
              aria-posinset={index + 1}
              aria-setsize={hasMore ? -1 : items.length}
              className="absolute inset-x-0 top-0"
              style={{ transform: 'translateY(' + String(start - margin) + 'px)' }}
            >
              {children(item)}
            </li>
          )
        );
      })}
    </ul>
  );
}
