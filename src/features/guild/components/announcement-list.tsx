import { ChevronDown, Pin } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { errorMessage } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { GuildHtml } from '../../../shared/text';
import { formatDay, formatTime } from '../../../shared/time/schedule';
import { useOnline } from '../../../shared/ui/connectivity';
import { RetryButton } from '../../../shared/ui/retry-button';
import { announcementCopy as copy } from '../announcement-copy';
import type { Announcement } from '../api';
import type { useGuildAnnouncements } from '../queries';

function AnnouncementCard({
  item,
  first,
  children,
}: {
  item: Announcement;
  first: boolean;
  children?: ReactNode;
}) {
  const [manual, setExpanded] = useState<boolean>();
  const expanded = manual ?? first;
  const id = useId();
  return (
    <article aria-label={item.title} className="min-w-0 rounded-lg bg-surface">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3.5 text-left hover:bg-secondary lg:px-5 lg:py-4"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => {
          setExpanded(!expanded);
        }}
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            {item.pinned && (
              <span className="inline-flex items-center gap-1 font-bold text-accent">
                <Pin size={15} aria-hidden="true" />
                {copy.pin}
              </span>
            )}
            <time dateTime={item.created_at}>
              {formatDay(item.created_at)} {formatTime(item.created_at)}
            </time>
          </span>
          <bdi className="mt-1.5 block text-base font-bold text-title [overflow-wrap:anywhere] lg:text-prominent">
            {item.title}
          </bdi>
        </span>
        <ChevronDown
          className={expanded ? 'shrink-0 rotate-180' : 'shrink-0'}
          size={16}
          aria-hidden="true"
        />
      </button>
      <div hidden={!expanded} id={id}>
        {expanded && (
          <>
            <GuildHtml
              html={item.body_html}
              className="px-4 pb-4 text-md leading-6 [overflow-wrap:anywhere] lg:px-5 lg:text-lg lg:leading-7"
            />
            {children}
          </>
        )}
      </div>
    </article>
  );
}

export function AnnouncementList({
  query,
  actions,
}: {
  query: ReturnType<typeof useGuildAnnouncements>;
  actions: (item: Announcement) => ReactNode;
}) {
  const online = useOnline();
  if (!online || query.fetchStatus === 'paused') {
    return (
      <p className="rounded-lg bg-surface p-4 text-md" role="status">
        {commonCopy.offline}
      </p>
    );
  }
  if (query.isError && !query.isFetching) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface p-4">
        <p role="alert" className="text-md text-danger">
          {errorMessage(query.error)}
        </p>
        <RetryButton query={query} onRetry={query.refetch} />
      </div>
    );
  }
  if (!query.isFetchedAfterMount || !query.isSuccess) {
    return (
      <div aria-busy="true" className="h-28 animate-pulse rounded-lg bg-surface">
        <p className="sr-only">{copy.loading}</p>
      </div>
    );
  }
  if (!query.data.length) {
    return <p className="rounded-lg bg-surface p-4 text-md text-muted">{copy.empty}</p>;
  }
  return (
    <div className="grid gap-2.5">
      {query.data.map((item, index) => (
        <AnnouncementCard key={item.id} item={item} first={index === 0}>
          {actions(item)}
        </AnnouncementCard>
      ))}
    </div>
  );
}
