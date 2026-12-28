import { LayoutGrid, ListFilter, SlidersHorizontal, Users } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { errorMessage, isRetryable, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { SidePanel } from '../../../shared/ui/app-shell';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { FlashNotice } from '../../../shared/ui/flash-notice';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import { catalogName, useJobClasses } from '../../catalog';
import { useMe, useOwnCharacters } from '../../identity';
import { createCopy, entryCopy, lobbyCopy as copy, partyTypes, roomCopy } from '../copy';
import { usePartyListEvents } from '../events';
import { useBlockedRoom } from '../hooks/use-blocked-room';
import { useHoverPreview } from '../hooks/use-hover-preview';
import { usePartyEntry } from '../hooks/use-party-entry';
import { useParties } from '../queries';
import type { BlockedRoom } from '../room';
import { hasConditions, type LobbyFilters } from '../rules';
import type { Jobs } from '../vacancy';
import type CreateRoomForm from './create-room';
import { EntryDialogs } from './entry-dialogs';
import { FilterDialog } from './filter-dialog';
import { headingStyle, Notice } from './notice';
import { RoomList, RoomListSkeleton } from './room-list';
import { RoomPreview } from './room-preview';

const types = [undefined, 'BOSS', 'GROUP', 'TRAINING'] as const;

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
  onEntered: (partyId: string) => void;
  /** 看不到而退回大廳的房間。 */
  blocked: BlockedRoom | undefined;
  /** 讀完 blocked 後呼叫，由路由從瀏覽紀錄清除。 */
  onBlockedRead: () => void;
}

export function Lobby({
  filters,
  onFilter,
  openedId,
  onOpen,
  onBack,
  onGone,
  onEntered,
  blocked,
  onBlockedRead,
}: LobbyProps) {
  usePartyListEvents();
  const desktop = useIsDesktop();
  const online = useOnline();
  const list = useParties(filters);
  const { data: jobs } = useJobClasses();
  const seconds = useRetrySeconds(retryDeadline(list.error, list.errorUpdatedAt));
  const own = useOwnCharacters();
  const entry = usePartyEntry(onEntered);
  // 送出期間與失敗後保留預覽，使用者才看得到結果。
  const hover = useHoverPreview({
    // 一次只送出一個操作，否則兩個結果會依序換頁。
    busy: entry.active,
    pinned: entry.failure?.partyId !== undefined,
    onChange: entry.clearRoom,
  });
  const [filtering, setFiltering] = useState(false);

  const { data: me } = useMe();
  const account = me?.account.id;
  /** 關閉後為 false，保留填過的內容。還沒開啟過，或換帳號、登出後為 undefined。 */
  const [creating, setCreating] = useState<boolean>();
  const [CreateRoom, setCreateRoom] = useState<typeof CreateRoomForm>();
  const [seen, setSeen] = useState(account);
  if (seen !== account) {
    setSeen(account);
    // 剛登入時接著開啟視窗，會比畫面更早取得新的帳號，不能清除。
    if (seen) setCreating(undefined);
  }

  /**
   * 多數人只瀏覽大廳，建房視窗等開啟時才下載。
   * 開著的分頁在網站更新後會找不到舊的檔案，不能讓下載失敗中斷整個大廳。
   */
  async function openCreate() {
    setCreating(true);
    try {
      const { default: form } = await import('./create-room');
      setCreateRoom(() => form);
    } catch (error) {
      setCreating(undefined);
      throw error;
    }
  }

  const rooms = list.data;
  const previewId = desktop ? hover.id : openedId;
  const previewed = rooms?.find(({ id }) => id === previewId);
  const gone = Boolean(previewId && rooms && !previewed);
  const failed = entry.failure;
  // 目前預覽的房間在預覽內說明原因，其他的顯示在列表上方。
  const inPreview = failed?.partyId !== undefined && failed.partyId === previewed?.id;
  const returned = useBlockedRoom(blocked, {
    busy:
      entry.active ||
      failed !== undefined ||
      filtering ||
      creating === true ||
      openedId !== undefined,
    onRead: onBlockedRead,
    enter: entry.enter,
  });
  const notice = (inPreview ? undefined : failed?.text) ?? returned.notice;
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
      {seconds ? commonCopy.retryIn(seconds) : copy.reload}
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
          <div className="flex gap-2.5">
            {rooms?.length !== 0 && (
              <Button
                variant="quick"
                className="max-lg:px-3"
                disabled={!online || entry.active || entry.seconds > 0}
                onClick={() => {
                  entry.quickJoin(filters);
                }}
              >
                {entry.seconds
                  ? commonCopy.retryIn(entry.seconds)
                  : entry.quickJoining
                    ? copy.quickJoining
                    : copy.quickJoin}
              </Button>
            )}
            <Button
              className="max-lg:px-3"
              disabled={!online || entry.active || entry.seconds > 0}
              onClick={() => {
                entry.create(openCreate);
              }}
            >
              {/* 下載期間不停用，視窗關閉後焦點才能回到按鈕。重複按不會重複下載。 */}
              {creating && !CreateRoom ? (
                entryCopy.sending
              ) : (
                <span>
                  <span aria-hidden="true">＋ </span>
                  {createCopy.create}
                </span>
              )}
            </Button>
          </div>
        </div>
        <div className="mt-4.25 mb-1.75 flex items-center justify-between gap-2 lg:mt-6 lg:mb-3.75">
          {conditioned ? (
            <div className="flex min-w-0 items-center gap-1">
              <ul aria-label={copy.conditions} className="flex min-w-0 flex-wrap gap-x-2 gap-y-1.5">
                {labels.map((label) => (
                  <li
                    key={label}
                    className="max-w-full truncate rounded-tab bg-selected px-2 py-1 text-xs font-bold text-accent"
                  >
                    {label}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="min-h-11 shrink-0 px-3 text-md font-bold lg:font-normal"
                onClick={clear}
              >
                {copy.clear}
              </button>
            </div>
          ) : (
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
          )}
          <button
            type="button"
            className="-mr-2 flex min-h-11 shrink-0 items-center gap-2.5 px-2 text-md font-bold lg:gap-5 lg:font-normal"
            onClick={openFilter}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            {copy.filter}
          </button>
        </div>
        {!rooms && <RoomListSkeleton desktop={desktop} />}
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
            desktop={desktop}
            selectedId={previewId}
            preview={hover}
            onOpen={(id, card) => {
              if (!desktop) onOpen(id);
              else if (card) hover.enter(id, card);
              else hover.show(id);
            }}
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

  function close() {
    if (desktop) hover.close();
    else {
      entry.clearRoom();
      onBack();
    }
  }
  return (
    <div className="relative">
      {content()}
      <FlashNotice
        // 蓋在類型列上。
        className="top-12.5 left-12.5 w-61.5 lg:top-14 lg:right-32 lg:left-auto lg:w-72.5 lg:max-w-[calc(100%-8rem)]"
        text={notice}
        onEnd={() => {
          entry.clear();
          returned.clearNotice();
        }}
      />
      <EntryDialogs entry={entry} />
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
      {CreateRoom && creating !== undefined && me?.character && (
        <CreateRoom
          key={account}
          leader={me.character}
          guest={me.account.kind === 'GUEST'}
          open={creating}
          onCreated={onEntered}
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
      {previewed && (
        <SidePanel onClose={close}>
          <RoomPreview
            room={previewed}
            jobs={jobs}
            characters={own?.filter(({ is_active }) => is_active) ?? []}
            desktop={desktop}
            entered={desktop ? hover.entered : undefined}
            sending={entry.busyId === previewed.id}
            seconds={entry.seconds}
            disabled={!online || entry.active || entry.seconds > 0}
            error={failed?.partyId === previewed.id ? failed.text : undefined}
            onEnter={() => {
              entry.enter(previewed.id);
            }}
            onJoin={(slotOrder) => {
              entry.joinAt(previewed.id, slotOrder);
            }}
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
    </div>
  );
}

function typeLabel(type: LobbyFilters['type'], desktop: boolean) {
  if (!type) return copy.allTypes;
  return type === 'GROUP' && !desktop ? copy.shortGroup : partyTypes[type];
}
