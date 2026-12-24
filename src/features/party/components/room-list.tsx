import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { useHoverPreview } from '../hooks/use-hover-preview';
import type { Room } from '../room';
import type { Jobs } from '../vacancy';
import { RoomCard } from './room-card';

/** 切換桌機與手機版面時要重新掛載，才會套用新的卡片高度。 */
export function RoomList({
  rooms,
  jobs,
  desktop,
  selectedId,
  preview,
  onOpen,
  hasMore,
  canLoadMore,
  onLoadMore,
}: {
  rooms: Room[];
  jobs: Jobs;
  desktop: boolean;
  selectedId: string | undefined;
  preview: ReturnType<typeof useHoverPreview>;
  onOpen: (id: string) => void;
  hasMore: boolean;
  /** 還有下一頁，而且目前沒有讀取中或等待重試。 */
  canLoadMore: boolean;
  onLoadMore: () => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- 專案沒有使用 React Compiler，結果也沒有傳給記憶化的元件。
  const virtualizer = useVirtualizer({
    count: rooms.length,
    getScrollElement: () => list.current?.closest('main') ?? null,
    getItemKey: (index) => rooms[index]?.id ?? index,
    estimateSize: () => (desktop ? 108 : 88),
    gap: desktop ? 13 : 9,
    // 列表上方的標題與條件不計入位置，高度約兩張卡片，由多渲染的卡片涵蓋。
    overscan: 5,
  });
  const items = virtualizer.getVirtualItems();
  const atEnd = items.at(-1)?.index === rooms.length - 1;
  const loadMore = useEffectEvent(onLoadMore);
  useEffect(() => {
    if (atEnd && canLoadMore) loadMore();
  }, [atEnd, canLoadMore]);

  return (
    <ul ref={list} className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {items.map(({ key, index, size, start }) => {
        const room = rooms[index];
        return (
          room && (
            <li
              key={key}
              aria-setsize={hasMore ? -1 : rooms.length}
              aria-posinset={index + 1}
              className="absolute inset-x-0 top-0"
              style={{ height: size, transform: `translateY(${String(start)}px)` }}
            >
              <RoomCard
                room={room}
                jobs={jobs}
                selected={room.id === selectedId}
                onClick={() => {
                  onOpen(room.id);
                }}
                {...(desktop && {
                  onFocus: () => {
                    preview.show(room.id);
                  },
                  onBlur: preview.leave,
                  onPointerEnter: () => {
                    preview.show(room.id);
                  },
                  onPointerLeave: ({ pointerType }) => {
                    // 觸控放開手指就會離開，保留預覽到點選其他地方。
                    if (pointerType !== 'touch') preview.leave();
                  },
                })}
              />
            </li>
          )
        );
      })}
    </ul>
  );
}
