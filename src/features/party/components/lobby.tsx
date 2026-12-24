import { LayoutGrid, ListFilter, type LucideIcon, SlidersHorizontal, Users } from 'lucide-react';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { errorMessage, isRetryable, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { SidePanel } from '../../../shared/ui/app-shell';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import { catalogName, useJobClasses } from '../../catalog';
import { lobbyCopy as copy, partyTypes, roomCopy } from '../copy';
import { usePartyListEvents } from '../events';
import { useHoverPreview } from '../hooks/use-hover-preview';
import { useParties } from '../queries';
import { hasConditions, type LobbyFilters } from '../rules';
import type { Jobs } from '../vacancy';
import { FilterDialog } from './filter-dialog';
import { RoomList } from './room-list';
import { RoomPreview } from './room-preview';

const types = [undefined, 'BOSS', 'GROUP', 'TRAINING'] as const;
const headingStyle = 'text-xl font-bold text-title lg:text-[26px] lg:leading-9 lg:font-normal';

/** 標籤省略已由其他條件決定的項目：目標決定類型，職業或等級只會列出招募中的房間。 */
function conditionLabels(filters: LobbyFilters, jobs: Jobs) {
  const { type, target, job_class_id: job, level, time_scope, status } = filters;
  return [
    target ?? (type && partyTypes[type]),
    job !== undefined && jobs && catalogName(jobs, job),
    level && roomCopy.level(level),
    time_scope && roomCopy.now,
    status && job === undefined && !level && copy.recruiting,
  ].filter((label) => typeof label === 'string');
}

interface LobbyProps {
  filters: LobbyFilters;
  onFilter: (filters: LobbyFilters) => void;
  /** 手機開啟中的預覽。留在瀏覽紀錄，才能用系統的返回手勢關閉。 */
  openedId: string | undefined;
  onOpen: (id: string) => void;
  onBack: () => void;
  /** 開啟中的房間已不在列表。 */
  onGone: () => void;
}

export function Lobby({ filters, onFilter, openedId, onOpen, onBack, onGone }: LobbyProps) {
  usePartyListEvents();
  const desktop = useIsDesktop();
  const online = useOnline();
  const list = useParties(filters);
  const { data: jobs } = useJobClasses();
  const seconds = useRetrySeconds(retryDeadline(list.error, list.errorUpdatedAt));
  const hover = useHoverPreview();
  const [filtering, setFiltering] = useState(false);

  const rooms = list.data;
  const previewId = desktop ? hover.id : openedId;
  const previewed = rooms?.find(({ id }) => id === previewId);
  const gone = Boolean(previewId && rooms && !previewed);
  const collapse = useEffectEvent(() => {
    if (desktop) hover.hide();
    else onGone();
  });
  useEffect(() => {
    if (gone) collapse();
  }, [gone]);

  const labels = conditionLabels(filters, jobs);
  const conditioned = hasConditions(filters);
  const unavailable = !list.error || isRetryable(list.error);
  function openFilter() {
    setFiltering(true);
  }
  function clear() {
    onFilter({});
  }
  const reload = (
    <Button
      disabled={!online || list.isFetching || seconds > 0}
      onClick={() => {
        void (list.nextPageFailed ? list.fetchNextPage() : list.refetch());
      }}
    >
      {seconds ? copy.retryIn(seconds) : copy.reload}
    </Button>
  );

  function content() {
    // 讀取失敗時，先前的「沒有房間」可能已經過期。
    if (rooms ? rooms.length === 0 && list.isError : !(list.isPending && online)) {
      return (
        <Notice
          title={unavailable ? copy.unavailable : copy.title}
          subtitle={copy.lobby}
          icon={LayoutGrid}
          text={<p role="alert">{unavailable ? copy.failed : errorMessage(list.error)}</p>}
        >
          <Button variant="secondary" onClick={openFilter}>
            {copy.adjust}
          </Button>
          {reload}
        </Notice>
      );
    }
    if (rooms?.length === 0 && conditioned) {
      return (
        <Notice
          title={copy.noMatch}
          subtitle={labels.join(' · ')}
          icon={ListFilter}
          text={<p>{copy.noMatchDetail}</p>}
        >
          <Button variant="secondary" onClick={clear}>
            {copy.clearAll}
          </Button>
          <Button onClick={openFilter}>{copy.adjust}</Button>
        </Notice>
      );
    }
    return (
      <>
        <div className="flex h-8.5 items-center justify-between">
          <h2 className={headingStyle}>{copy.title}</h2>
          {conditioned && <Button onClick={openFilter}>{copy.filterRooms}</Button>}
        </div>
        <div className="mt-4.25 mb-1.75 flex items-center justify-between gap-2 lg:mt-6 lg:mb-3.75">
          {conditioned ? (
            <>
              <ul aria-label={copy.conditions} className="flex min-w-0 flex-wrap gap-x-4 gap-y-1.5">
                {labels.map((label) => (
                  <li
                    key={label}
                    className="max-w-full truncate rounded-tab bg-selected px-1.25 py-1 text-xs text-accent"
                  >
                    {label}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="-mr-3 min-h-11 shrink-0 px-3 text-md font-bold lg:font-normal"
                onClick={clear}
              >
                {copy.clear}
              </button>
            </>
          ) : (
            <>
              <div role="group" aria-label={copy.types} className="flex">
                {types.map((type) => (
                  <button
                    key={type ?? 'ALL'}
                    type="button"
                    aria-pressed={filters.type === type}
                    className="group flex min-h-11 items-center text-sm font-bold lg:text-md lg:font-normal"
                    onClick={() => {
                      onFilter(type ? { type } : {});
                    }}
                  >
                    <span className="rounded-md px-2.5 py-2 group-aria-pressed:bg-selected group-aria-pressed:text-accent lg:px-3.75 lg:py-1.75">
                      {typeLabel(type, desktop)}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="-mr-2 flex min-h-11 shrink-0 items-center gap-2.5 px-2 text-md font-bold lg:gap-5 lg:font-normal"
                onClick={openFilter}
              >
                <SlidersHorizontal size={17} aria-hidden="true" />
                {copy.filter}
              </button>
            </>
          )}
        </div>
        {!rooms && <Skeleton />}
        {rooms && list.isError && !list.nextPageFailed && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-surface py-2 pr-2 pl-4">
            <p role="alert" className="text-md text-notice">
              {copy.failed}
            </p>
            {reload}
          </div>
        )}
        {rooms?.length === 0 && (
          <div className="flex flex-col items-center gap-4 rounded-xl bg-surface px-4 py-16 text-muted">
            <Users size={36} aria-hidden="true" />
            <p>{copy.empty}</p>
          </div>
        )}
        {rooms && rooms.length > 0 && (
          <RoomList
            key={String(desktop)}
            rooms={rooms}
            jobs={jobs}
            desktop={desktop}
            selectedId={previewId}
            preview={hover}
            onOpen={desktop ? hover.show : onOpen}
            hasMore={list.hasNextPage}
            canLoadMore={list.hasNextPage && !list.isFetching && !list.isError}
            onLoadMore={() => void list.fetchNextPage()}
          />
        )}
        {list.isFetchingNextPage && (
          <p className="py-4 text-center text-md text-muted">{copy.loadingMore}</p>
        )}
        {list.nextPageFailed && (
          <div className="flex items-center justify-center gap-4 py-3">
            <p role="alert" className="text-md text-notice">
              {copy.moreFailed}
            </p>
            {reload}
          </div>
        )}
      </>
    );
  }

  const close = desktop ? hover.hide : onBack;
  return (
    <>
      {content()}
      {filtering && (
        <FilterDialog
          filters={filters}
          onApply={(next) => {
            setFiltering(false);
            onFilter(next);
          }}
          onClose={() => {
            setFiltering(false);
          }}
        />
      )}
      {previewed && (
        <SidePanel onClose={close}>
          <RoomPreview
            room={previewed}
            jobs={jobs}
            desktop={desktop}
            onClose={close}
            {...(desktop && {
              onPointerEnter: hover.keep,
              onPointerLeave: hover.leave,
              onFocus: hover.keep,
              onBlur: hover.leave,
            })}
          />
        </SidePanel>
      )}
    </>
  );
}

function typeLabel(type: LobbyFilters['type'], desktop: boolean) {
  if (!type) return copy.allTypes;
  return type === 'GROUP' && !desktop ? copy.shortGroup : partyTypes[type];
}

function Notice({
  title,
  subtitle,
  icon: Icon,
  text,
  children,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  text: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <h2 className={headingStyle}>{title}</h2>
      <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere] lg:text-lg">{subtitle}</p>
      <div className="mt-15 flex min-h-104 flex-col items-center gap-8 rounded-lg bg-surface px-3.5 pt-12 pb-10.5 text-center lg:mt-21">
        <span className="grid size-17.5 place-items-center rounded-xl bg-selected text-accent">
          <Icon size={36} aria-hidden="true" />
        </span>
        <div className="font-bold text-title lg:text-xl lg:font-normal">{text}</div>
        <div className="mt-auto grid w-full max-w-154 grid-cols-2 gap-3">{children}</div>
      </div>
    </>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" className="grid animate-pulse gap-2.25 lg:gap-3.25">
      <p className="sr-only">{copy.loading}</p>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="h-22 rounded-lg bg-surface lg:h-27" />
      ))}
    </div>
  );
}
