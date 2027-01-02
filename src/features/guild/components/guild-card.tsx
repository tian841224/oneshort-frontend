import type { UseQueryResult } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { type LucideIcon, Shield, Users } from 'lucide-react';
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import { guildText } from '../../../shared/text';
import { RetryButton } from '../../../shared/ui/retry-button';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import type { GuildSummary, MyGuild } from '../api';
import { guildCopy as copy, joinLabel, roleLabel } from '../copy';
import { guildIcon } from '../icons';

export const headingStyle =
  'text-xl font-bold text-title lg:text-[26px] lg:leading-9 lg:font-normal';
export const sectionStyle = 'text-base font-bold text-title lg:text-xl lg:font-normal';

export function Message({
  children,
  failed = false,
  icon: Icon = Shield,
  text,
}: {
  children?: ReactNode;
  failed?: boolean;
  icon?: LucideIcon;
  text: string;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl bg-surface px-4 py-14 text-center text-md">
      <Icon size={36} aria-hidden="true" className="text-muted" />
      <p role={failed ? 'alert' : undefined} className={failed ? 'text-danger' : 'text-title'}>
        {text}
      </p>
      {children}
    </div>
  );
}

export function Unread({
  query,
  onRetry = query.refetch,
}: {
  query: Pick<
    UseQueryResult,
    'error' | 'errorUpdatedAt' | 'isFetching' | 'fetchStatus' | 'refetch'
  >;
  onRetry?: () => unknown;
}) {
  if ((query.error && !query.isFetching) || query.fetchStatus === 'paused') {
    return (
      <Message failed text={copy.failed}>
        <RetryButton query={query} onRetry={onRetry} />
      </Message>
    );
  }
  return (
    <div aria-busy="true" className="grid animate-pulse gap-2.5 lg:gap-3">
      <p className="sr-only">{copy.loading}</p>
      {[1, 2, 3].map((key) => (
        <div key={key} className="h-19 rounded-lg bg-surface lg:h-22" />
      ))}
    </div>
  );
}

type Guild = GuildSummary | MyGuild;

function GuildCard({ guild, onOpen }: { guild: Guild; onOpen: (id: string) => void }) {
  const description = guildText(guild.description_html);
  const role = 'my_role' in guild ? guild.my_role : null;
  const mode = guild.join_mode;
  return (
    <button
      type="button"
      onClick={() => {
        onOpen(guild.id);
      }}
      className="flex size-full items-center gap-3 rounded-lg bg-surface px-3 text-left hover:bg-secondary lg:gap-4 lg:px-5"
    >
      <img
        referrerPolicy="no-referrer"
        alt=""
        src={guildIcon(guild.icon_version).src}
        className="size-10.5 shrink-0 object-contain lg:size-11.5"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <bdi className="truncate text-base font-bold text-title lg:text-prominent">
          {guild.name}
        </bdi>
        {description && <bdi className="truncate text-sm lg:text-md">{description}</bdi>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 text-sm lg:text-md">
        <span className="flex items-center gap-1.5 text-title">
          <Users aria-hidden="true" size={15} />
          {copy.members(guild.member_count)}
        </span>
        <span className={role ? 'font-bold text-accent' : mode === 'OPEN' ? 'text-recruiting' : ''}>
          {role ? roleLabel(role) : joinLabel(mode)}
        </span>
      </span>
    </button>
  );
}

export function GuildCards({
  guilds,
  label,
  onOpen,
  hasMore = false,
  onMore,
}: {
  guilds: Guild[];
  label: string;
  onOpen: (id: string) => void;
  hasMore?: boolean;
  onMore?: (() => void) | undefined;
}) {
  const desktop = useIsDesktop();
  const list = useRef<HTMLUListElement>(null);
  const [margin, setMargin] = useState(0);
  useEffect(() => {
    const node = list.current;
    const main = node?.closest('main');
    if (!node || !main) return;
    // 探索列表上方還有已加入清單，高度會隨會籍與視窗寬度改變。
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
  // eslint-disable-next-line react-hooks/incompatible-library -- 與站內列表相同，不將結果傳給記憶化的元件。
  const virtualizer = useVirtualizer({
    count: guilds.length,
    getScrollElement: () => list.current?.closest('main') ?? null,
    getItemKey: (index) => guilds[index]?.id ?? index,
    estimateSize: () => (desktop ? 88 : 76),
    gap: desktop ? 12 : 10,
    overscan: 5,
    scrollMargin: margin,
  });
  const rows = virtualizer.getVirtualItems();
  const atEnd = guilds.length === 0 || rows.at(-1)?.index === guilds.length - 1;
  const canLoad = Boolean(onMore);
  const more = useEffectEvent(() => onMore?.());
  useEffect(() => {
    if (atEnd && canLoad) more();
  }, [atEnd, canLoad]);
  return (
    <ul
      ref={list}
      aria-label={label}
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {rows.map(({ key, index, start, size }) => {
        const guild = guilds[index];
        return (
          guild && (
            <li
              key={key}
              className="absolute inset-x-0 top-0"
              aria-posinset={index + 1}
              aria-setsize={hasMore ? -1 : guilds.length}
              style={{ height: size, transform: 'translateY(' + String(start - margin) + 'px)' }}
            >
              <GuildCard guild={guild} onOpen={onOpen} />
            </li>
          )
        );
      })}
    </ul>
  );
}
