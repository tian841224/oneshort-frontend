import type { UseQueryResult } from '@tanstack/react-query';
import { Clock, Users } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useEffectEvent, useId, useRef } from 'react';
import { errorMessage, isRetryable } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { formatDayTitle, formatTime } from '../../../shared/time/schedule';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { FlashNotice } from '../../../shared/ui/flash-notice';
import { Initial } from '../../../shared/ui/initial';
import { RetryButton } from '../../../shared/ui/retry-button';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import {
  confirmedMe,
  type OwnCharacter,
  useMe,
  useOwnCharacters,
  useRequestIdentity,
} from '../../identity';
import { roomCopy } from '../copy';
import { memberCopy, myCopy as copy, pageCopy, participationCopy } from '../page-copy';
import { PartySubscription } from '../events';
import { useMyHistoryEvents, useMyPartyEvents } from '../page-events';
import { useCreateRoom } from '../hooks/use-create-room';
import { useCheckParty } from '../hooks/use-enter-party';
import { useOperation } from '../hooks/use-operation';
import { usePartyEntry } from '../hooks/use-party-entry';
import { useMyApplications, useMyHistory } from '../page-queries';
import { useMyRooms, useRefreshLists } from '../queries';
import { departure, type OwnApplication, type Participation, type Room } from '../room';
import { CreateButton, CreateDialog } from './create-entry';
import { MemberDialog } from './member-dialog';
import { headingStyle } from './notice';
import { RoomCard } from './room-card';
import { RoomListSkeleton } from './room-list';
import { RoomThumbnail } from './room-thumbnail';

const views = ['rooms', 'applications', 'history'] as const;
type View = (typeof views)[number];

const failures: Record<View, string> = {
  rooms: copy.roomsFailed,
  applications: copy.applicationsFailed,
  history: copy.historyFailed,
};

/** 這個畫面只用到建立房間與顯示原因，不會取得看房或入隊的資格。 */
function unused() {
  return;
}

/** 本人的隊伍、等待審核的申請與參與紀錄。 */
export function MyParties({
  view,
  onView,
  onBack,
  onEnter,
}: {
  view: View;
  onView: (view: View) => void;
  /** 回到大廳。 */
  onBack: () => void;
  onEnter: (partyId: string) => void;
}) {
  const online = useOnline();
  const identity = useMe();
  const me = confirmedMe(identity);
  const account = me?.account.id;
  const requestIdentity = useRequestIdentity();
  const own = useOwnCharacters();
  const applications = useMyApplications(account);
  const entry = usePartyEntry(unused);
  const creation = useCreateRoom();
  const checkParty = useCheckParty({ allowClosed: true });
  const refreshLists = useRefreshLists();
  const operation = useOperation<{ application: string }>(me === null ? null : account);
  const { dialog } = operation;
  // 撤權或換人後，視窗不保留舊申請的房名。
  const withdrawing = account
    ? applications.data?.find(({ id }) => id === dialog?.application)
    : undefined;
  if (dialog && !withdrawing) operation.close();

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // 取消後那張卡片已經移除，重試後按鈕也已經移除，焦點移到標題，鍵盤操作才能從這個畫面繼續。
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [withdrawing, account, identity.isError]);

  function clear() {
    entry.clear();
    operation.clear();
  }

  /** 最近一次點選。又點選其他房間、開關視窗、切換分頁或離開後，先前確認的結果不再處理。 */
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current += 1;
    },
    [view, creation.creating, withdrawing],
  );
  async function open(partyId: string) {
    const turn = ++latest.current;
    clear();
    if (!account) return;
    if (!online) {
      entry.report(partyId, commonCopy.offline);
      return;
    }
    const reason = await checkParty(partyId, account);
    if (turn !== latest.current) return;
    if (reason === undefined) {
      onEnter(partyId);
      return;
    }
    entry.report(partyId, reason);
    // 清單上的房間可能已經關閉或變更。
    refreshLists();
  }

  const shared = { heading, onBack, onOpen: (partyId: string) => void open(partyId) };
  function content() {
    if (me === null) {
      return (
        <Message text={copy.signIn}>
          <Button
            onClick={() => {
              requestIdentity();
            }}
          >
            {copy.login}
          </Button>
        </Message>
      );
    }
    if (!me) return <Unread query={identity} failed={failures[view]} />;
    switch (view) {
      case 'rooms':
        return <Rooms account={me.account.id} {...shared} />;
      case 'applications':
        return (
          <Applications
            query={applications}
            own={own}
            onWithdraw={(application) => {
              entry.clear();
              operation.open({ application: application.id });
            }}
            {...shared}
          />
        );
      case 'history':
        return <History account={me.account.id} {...shared} />;
    }
  }

  const count = applications.data?.length;
  const character = own?.find(({ id }) => id === withdrawing?.character_id);
  return (
    <div className="relative">
      {account && <MyPartyEvents account={account} applications={applications.data} />}
      {/* 清單很長時，捲動後仍要看得到。 */}
      <div className="sticky top-0 z-10 h-0">
        <FlashNotice
          className="inset-x-0 -top-1.5 mx-auto w-72.5 max-w-full text-md lg:-top-5"
          text={entry.failure?.text ?? (account && !dialog ? operation.text : undefined)}
          onEnd={clear}
        />
      </div>
      <div className="flex h-8.5 items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className={headingStyle + ' outline-none'}>
          {copy.title}
        </h2>
        {me && <CreateButton entry={entry} creation={creation} />}
      </div>
      <nav aria-label={copy.tabs} className="mt-3 mb-1.5 flex lg:mt-5 lg:mb-3">
        {views.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={item === view ? 'page' : undefined}
            className="group flex min-h-11 items-center text-sm font-bold lg:text-md lg:font-normal"
            onClick={() => {
              clear();
              onView(item);
            }}
          >
            <span className="rounded-md px-2.5 py-2 group-aria-[current]:bg-selected group-aria-[current]:text-accent lg:px-3.75 lg:py-1.75">
              {copy[item]}
              {item === 'applications' && Boolean(count) && (
                <>
                  {' '}
                  <span className="ml-0.5 font-bold text-accent">{count}</span>
                </>
              )}
            </span>
          </button>
        ))}
      </nav>
      {content()}
      <CreateDialog creation={creation} onCreated={onEnter} />
      {withdrawing && account && (
        <MemberDialog
          action={{
            kind: 'withdraw',
            room: withdrawing.party.title,
            characters: character ? [character] : [],
            applications: [withdrawing],
          }}
          partyId={withdrawing.party_id}
          account={account}
          operation={operation}
        />
      )}
    </div>
  );
}

function MyPartyEvents({
  account,
  applications,
}: {
  account: string;
  applications: OwnApplication[] | undefined;
}) {
  const { data: rooms } = useMyRooms(account);
  const reread = useMyPartyEvents(applications);
  // 隱藏期間的變動只通知房內，因此要另外訂閱。
  return rooms
    ?.filter(({ status }) => status === 'HIDDEN')
    .map(({ id }) => (
      <PartySubscription key={id} account={account} partyId={id} onJoined={reread} />
    ));
}

/** 沒有清單可以顯示時的說明，附上接下來可以做的操作。 */
function Message({
  text,
  failed = false,
  children,
}: {
  text: string;
  failed?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mt-3 flex flex-col items-center gap-4 rounded-xl bg-surface px-4 py-16 text-center text-md leading-5.5 lg:mt-4.5 [&>button]:mt-1 [&>button]:px-5.5">
      <Users size={36} aria-hidden="true" className="text-muted" />
      <p role={failed ? 'alert' : undefined} className={failed ? 'text-danger' : 'text-title'}>
        {text}
      </p>
      {children}
    </div>
  );
}

type Query = Pick<
  UseQueryResult,
  'error' | 'errorUpdatedAt' | 'isError' | 'isFetching' | 'fetchStatus' | 'refetch'
>;

/** 還沒讀到內容，或讀取失敗。 */
function Unread({ query, failed }: { query: Query; failed: string }) {
  const desktop = useIsDesktop();
  const { error, fetchStatus, refetch } = query;
  if (!error && fetchStatus !== 'paused') return <RoomListSkeleton desktop={desktop} />;
  return (
    <Message failed text={error && !isRetryable(error) ? errorMessage(error) : failed}>
      <RetryButton query={query} onRetry={refetch} />
    </Message>
  );
}

function Failed({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="my-3 flex items-center justify-between gap-3 rounded-lg bg-surface py-2 pr-2 pl-4 first:mt-0">
      <p role="alert" className="text-md text-danger">
        {text}
      </p>
      {children}
    </div>
  );
}

interface TabProps {
  heading: RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
  onOpen: (partyId: string) => void;
}

/** 依讀取結果顯示清單、空清單或失敗說明。重讀失敗時保留先前的內容。 */
function Loaded<T>({
  query,
  view,
  empty,
  heading,
  onBack,
  children,
}: Omit<TabProps, 'onOpen'> & {
  query: Query & { data: T[] | undefined; nextPageFailed?: boolean };
  view: View;
  empty: string;
  children: (items: T[]) => ReactNode;
}) {
  const { data: items, isError, nextPageFailed, refetch } = query;
  // 讀取失敗時，先前的空清單可能已經過期。
  const readable = items && (items.length > 0 || !isError) ? items : undefined;
  const loaded = readable !== undefined;
  useEffect(() => {
    // 按下重試後按鈕已經移除，焦點移到標題。
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [heading, loaded, isError]);
  if (!readable) return <Unread query={query} failed={failures[view]} />;
  if (!readable.length) {
    return (
      <Message text={empty}>
        <Button onClick={onBack}>{roomCopy.back}</Button>
      </Message>
    );
  }
  return (
    <>
      {isError && !nextPageFailed && (
        <Failed text={pageCopy.failed}>
          <RetryButton query={query} onRetry={refetch} />
        </Failed>
      )}
      <div>{children(readable)}</div>
    </>
  );
}

const listStyle = 'grid grid-cols-1 gap-2.25 lg:gap-3.25';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="mt-4.5 first:mt-0 lg:mt-5.5">
      <h3 id={id} className="mb-2 text-lg leading-6 font-bold text-title lg:mb-2.5 lg:text-base">
        {title}
      </h3>
      <ul aria-labelledby={id} className={listStyle}>
        {children}
      </ul>
    </section>
  );
}

/** 已結束或只需要簡短資訊的房間。 */
function SmallCard({
  type,
  title,
  detail,
  status,
  onClick,
}: {
  type: Room['type'];
  title: string;
  detail: string;
  status?: ReactNode;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex h-18 w-full items-center gap-2.75 rounded-lg bg-surface pr-3.5 pl-2.5 text-left text-body lg:h-20 lg:gap-3.5 lg:pr-5.25 lg:pl-3"
      >
        <RoomThumbnail
          type={type}
          className="h-12 w-13.25 shrink-0 lg:h-14 lg:w-15 [&_svg]:size-6"
        />
        <span className="grid min-w-0 flex-1 gap-1.25 lg:gap-1">
          <span className="truncate text-lg leading-5.5 font-bold text-title lg:text-base lg:leading-5.5 lg:font-normal">
            {title}
          </span>
          <span className="truncate text-xs leading-4.5 text-muted lg:text-sm lg:leading-4.5">
            {detail}
          </span>
        </span>
        {status}
      </button>
    </li>
  );
}

function Rooms({ account, onOpen, ...props }: TabProps & { account: string }) {
  const query = useMyRooms(account);
  return (
    <Loaded query={query} view="rooms" empty={copy.noRooms} {...props}>
      {(rooms) => {
        const closed = rooms.filter(({ status }) => status === 'CLOSED');
        const opened = rooms.filter(({ status }) => status !== 'CLOSED');
        return (
          <>
            {[
              { title: copy.immediate, rooms: opened.filter((room) => room.scheduled_at === null) },
              { title: copy.scheduled, rooms: opened.filter((room) => room.scheduled_at !== null) },
            ].map(
              ({ title, rooms }) =>
                rooms.length > 0 && (
                  <Section key={title} title={title}>
                    {rooms.map((room) => (
                      <li key={room.id} className="h-22 lg:h-27">
                        <RoomCard
                          room={room}
                          onClick={() => {
                            onOpen(room.id);
                          }}
                        />
                      </li>
                    ))}
                  </Section>
                ),
            )}
            {closed.length > 0 && (
              <Section title={copy.closed}>
                {closed.map(({ id, type, title, target_name }) => (
                  <SmallCard
                    key={id}
                    type={type}
                    title={title}
                    detail={target_name}
                    onClick={() => {
                      onOpen(id);
                    }}
                  />
                ))}
              </Section>
            )}
          </>
        );
      }}
    </Loaded>
  );
}

function Applications({
  query,
  own,
  onWithdraw,
  onOpen,
  ...props
}: TabProps & {
  query: ReturnType<typeof useMyApplications>;
  own: OwnCharacter[] | undefined;
  onWithdraw: (application: OwnApplication) => void;
}) {
  return (
    <Loaded query={query} view="applications" empty={copy.noApplications} {...props}>
      {(applications) => (
        <ul aria-label={copy.applications} className={listStyle}>
          {applications.map((application) => {
            const { id, party, character_id } = application;
            const name = own?.find((character) => character.id === character_id)?.name;
            const time = departure(party);
            return (
              // 桌機欄寬不足時沿用手機的排版，否則時間會被按鈕擋住。
              <li
                key={id}
                className="flex h-22 items-center gap-2.75 rounded-lg bg-surface pr-3 xl:h-27 xl:gap-4.5 xl:pr-5.25"
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpen(party.id);
                  }}
                  className="flex h-full min-w-0 flex-1 items-center gap-2.75 rounded-lg pl-2.25 text-left text-body xl:gap-4.5 xl:pl-3"
                >
                  <RoomThumbnail
                    type={party.type}
                    className="h-17 w-19.5 shrink-0 xl:h-21 xl:w-30"
                  />
                  <span className="flex h-17 min-w-0 flex-1 flex-col justify-between xl:h-20">
                    <span className="truncate text-lg font-bold text-title xl:text-[18px] xl:font-normal">
                      {party.title}
                    </span>
                    <span className="flex min-w-0 items-center text-xs xl:gap-3.5 xl:text-md">
                      <span className="truncate">{party.target_name}</span>
                      <span className="shrink-0 whitespace-pre xl:hidden">{' · ' + time}</span>
                      <span
                        className={
                          'hidden shrink-0 items-center gap-1.5 xl:flex ' +
                          (party.scheduled_at === null ? 'text-recruiting' : '')
                        }
                      >
                        <Clock size={15} aria-hidden="true" />
                        {time}
                      </span>
                    </span>
                    {name && (
                      <span className="flex min-w-0 items-center gap-1.75 text-xs text-accent xl:text-sm">
                        <Initial name={name} size="mini" />
                        <span className="truncate">{name}</span>
                      </span>
                    )}
                  </span>
                </button>
                <Button
                  variant="secondary"
                  className="enabled:text-title max-xl:px-3"
                  aria-label={roomCopy.toward(memberCopy.withdraw, party.title)}
                  onClick={() => {
                    onWithdraw(application);
                  }}
                >
                  {memberCopy.withdraw}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Loaded>
  );
}

/** 依加入日期分段。紀錄已經依加入時間排列，同一天的都相鄰。 */
function byDay(history: Participation[]) {
  const days: { day: string; items: Participation[] }[] = [];
  for (const item of history) {
    const day = formatDayTitle(item.joined_at);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

function History({ account, onOpen, ...props }: TabProps & { account: string }) {
  const list = useMyHistory(account);
  useMyHistoryEvents(list.data);
  // 只保留最近幾天，筆數不多，直接讀完。
  const canLoadMore = list.hasNextPage && !list.isFetching && !list.isError;
  const loadMore = useEffectEvent(() => void list.fetchNextPage());
  useEffect(() => {
    if (canLoadMore) loadMore();
  }, [canLoadMore]);
  return (
    <>
      <Loaded query={list} view="history" empty={copy.noHistory} {...props}>
        {(history) =>
          byDay(history).map(({ day, items }) => (
            <Section key={day} title={day}>
              {items.map(({ party_id, type, title, joined_at, role, status }) => (
                <SmallCard
                  key={party_id}
                  type={type}
                  title={title}
                  detail={
                    copy.joinedAt(formatTime(joined_at)) +
                    (role === 'LEADER' ? ' · ' + roomCopy.leader : '')
                  }
                  status={
                    <span
                      className={
                        'shrink-0 text-xs font-bold lg:text-md ' +
                        (status === 'JOINED' ? 'text-recruiting' : '')
                      }
                    >
                      {participationCopy[status]}
                    </span>
                  }
                  onClick={() => {
                    onOpen(party_id);
                  }}
                />
              ))}
            </Section>
          ))
        }
      </Loaded>
      {list.isFetchingNextPage && (
        <p className="py-4 text-center text-md text-muted">{copy.loadingMore}</p>
      )}
      {list.data && list.nextPageFailed && (
        <Failed text={copy.moreFailed}>
          <RetryButton query={list} onRetry={list.fetchNextPage} />
        </Failed>
      )}
    </>
  );
}
