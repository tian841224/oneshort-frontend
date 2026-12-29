import { LayoutGrid } from 'lucide-react';
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import { ApiError, errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { useRealtimeRoom } from '../../../shared/realtime';
import { formatSchedule } from '../../../shared/time/schedule';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { useJobClasses } from '../../catalog';
import { useKnowsOwnCharacters, useMe, useOwnCharacters } from '../../identity';
import { entryCopy, lobbyCopy, roomCopy } from '../copy';
import { closeReasonCopy, editCopy, explain, pageCopy as copy, statusCopy } from '../page-copy';
import { usePartyEvents } from '../events';
import { type PartyEntry, usePartyEntry } from '../hooks/use-party-entry';
import type { PartyNotification } from '../outcome';
import {
  useApplicationQueue,
  useCloseParty,
  useLeaveVisit,
  useParty,
  usePartyWrites,
  usePendingApplications,
} from '../queries';
import {
  type BlockedRoom,
  departure,
  joinMethod,
  MAX_SLOTS,
  type Party,
  spareCharacters,
} from '../room';
import { leavableCharacters } from '../rules';
import { CloseDialog } from './close-dialog';
import { EntryDialogs } from './entry-dialogs';
import { type MemberAction, MemberDialog } from './member-dialog';
import { headingStyle, Notice } from './notice';
import { ReviewDialog, ReviewEntry } from './review-dialog';
import type RoomEditor from './room-editor';
import type { Editing } from './room-editor';
import { RoomThumbnail } from './room-thumbnail';
import { SlotList } from './slot-list';
import { MethodTag, tagStyle } from './tags';

/** 進房、入席後留在同一頁，由重讀的房間內容更新畫面。 */
function stay() {
  return;
}

export function RoomPage({
  partyId,
  returned: received,
  onReturnedRead,
  onBack,
  onHistory,
  onBlocked,
}: {
  partyId: string;
  /** 剛從登入頁或 Discord 返回。 */
  returned: boolean;
  /** 讀完 returned 後呼叫，由路由從瀏覽紀錄清除，重新整理後不再當成剛返回。 */
  onReturnedRead: () => void;
  onBack: () => void;
  /** 從已關閉的房間回到參與紀錄。 */
  onHistory: () => void;
  /** 看不到這間房，要退回大廳。 */
  onBlocked: (reason: BlockedRoom['reason']) => void;
}) {
  const party = useParty(partyId);
  const { data: me } = useMe();
  const entry = usePartyEntry(stay);
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(party.error, party.errorUpdatedAt));
  const code = party.error instanceof ApiError ? party.error.code : undefined;
  const [signedIn, setSignedIn] = useState(false);
  if (me && !signedIn) setSignedIn(true);
  const [returned] = useState(received);
  /** 最近一次讀到房間時仍在隊的帳號，不含不會被移出的管理者。自己離隊時清除。 */
  const member = useRef<string>(undefined);
  /** 本人確認離隊後，還沒重新讀到房間。 */
  const left = useRef(false);
  const remember = useEffectEvent(() => {
    if (!party.data) return;
    left.current = false;
    const { viewer, status } = party.data;
    const removable = viewer.is_member && !viewer.is_manager && status !== 'CLOSED';
    member.current = removable ? me?.account.id : undefined;
  });
  useEffect(() => {
    remember();
  }, [party.dataUpdatedAt]);
  const read = useEffectEvent(() => {
    if (received) onReturnedRead();
  });
  useEffect(() => {
    read();
  }, []);
  const blocked = code === 'PARTY_NOT_FOUND' || code === 'PARTY_PASSWORD_REQUIRED';
  const leave = useEffectEvent(() => {
    // 失去資格時資料會清除，以讀取成功的時間判斷是否看過這間房。
    const seen = party.dataUpdatedAt > 0;
    // 隊員不需密碼，隱藏的房間也看得到，看不到通常是已經被移出。
    if (me && member.current === me.account.id) onBlocked('removed');
    // 離開隱藏的房間後就看不到，不必說明原因。
    else if (code === 'PARTY_NOT_FOUND' && left.current) onBack();
    else if (code === 'PARTY_NOT_FOUND') onBlocked('closed');
    // 只有剛直接開啟網址才主動要求登入。看房途中失去資格、登出或取消登入時都不要求。
    else if (!me && (seen || signedIn || returned)) onBlocked('private');
    else onBlocked(seen ? 'expired' : 'locked');
  });
  useEffect(() => {
    if (blocked) leave();
  }, [blocked]);

  const back = (
    <Button variant="secondary" onClick={onBack}>
      {roomCopy.back}
    </Button>
  );
  const reload = (
    <Button
      disabled={!online || party.isFetching || seconds > 0}
      onClick={() => void party.refetch()}
    >
      {seconds ? commonCopy.retryIn(seconds) : lobbyCopy.reload}
    </Button>
  );

  function content() {
    if (blocked) return null;
    if (party.data) {
      return (
        // 換帳號時重新掛載，離隊視窗等狀態不沿用。
        <Room
          key={me?.account.id}
          party={party.data}
          entry={entry}
          onBack={onBack}
          onHistory={onHistory}
          onLeaving={() => {
            member.current = undefined;
            left.current = true;
          }}
        >
          {party.isError && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-surface py-2 pr-2 pl-4">
              <p role="alert" className="text-md text-danger">
                {copy.failed}
              </p>
              {reload}
            </div>
          )}
        </Room>
      );
    }
    if (party.isPending && online) return <RoomSkeleton />;
    return (
      <Notice
        title={roomCopy.detail}
        icon={LayoutGrid}
        text={<p role="alert">{party.error ? errorMessage(party.error) : lobbyCopy.unavailable}</p>}
      >
        {back}
        {reload}
      </Notice>
    );
  }

  return (
    <>
      {content()}
      <EntryDialogs entry={entry} />
    </>
  );
}

function RoomSkeleton() {
  return (
    <div aria-busy="true" className="animate-pulse">
      <p className="sr-only">{copy.loading}</p>
      <div className="h-8.5 w-32 rounded-lg bg-surface" />
      <div className="mt-4.5 h-25 rounded-[13px] bg-surface lg:h-35" />
      <div className="mt-12 grid gap-1.5">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-11.5 rounded-row bg-surface lg:h-15" />
        ))}
      </div>
    </div>
  );
}

/** 本人在這間房的身分優先，沒有身分時才顯示房間狀態。已滿由加入方式的標籤說明。 */
function standing({ status, viewer }: Party, full: boolean) {
  if (status === 'HIDDEN') return statusCopy[status];
  if (viewer.is_member) return copy.joined;
  if (viewer.has_pending_application) return copy.pending;
  if (viewer.is_visitor) return copy.visiting;
  if (full) return undefined;
  return Object.hasOwn(statusCopy, status) ? statusCopy[status] : status;
}

function Subscription({ room, onJoined }: { room: string; onJoined: () => void }) {
  useRealtimeRoom(room, onJoined);
  return null;
}

/** 房間的即時更新。離開房間期間卸載，不因資格消失而重讀即將離開的畫面。 */
function PartyEvents({
  party,
  onNotified,
}: {
  party: Party;
  onNotified: (notification: PartyNotification) => void;
}) {
  const { subscription, refresh } = usePartyEvents(party, onNotified);
  return (
    subscription && (
      <Subscription key={subscription} room={'party:' + party.id} onJoined={() => void refresh()} />
    )
  );
}

function Room({
  party,
  entry,
  onBack,
  onHistory,
  onLeaving,
  children,
}: {
  party: Party;
  entry: PartyEntry;
  onBack: () => void;
  onHistory: () => void;
  /** 本人確認離隊，送出前呼叫。 */
  onLeaving: () => void;
  children: ReactNode;
}) {
  const { viewer } = party;
  const online = useOnline();
  const { data: me } = useMe();
  const own = useOwnCharacters();
  const known = useKnowsOwnCharacters();
  const { data: jobs } = useJobClasses();
  const exit = useLeaveVisit(party.id);
  const close = useCloseParty(party.id);
  const { update, updateSlot } = usePartyWrites();
  const [closing, setClosing] = useState(false);
  /** 正在切換招募或隱藏。 */
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<Editing>();
  const [Editor, setEditor] = useState<typeof RoomEditor>();
  const [action, setAction] = useState<MemberAction>();
  // 入隊後其他角色仍可申請，這時 has_pending_application 固定為 false。
  const applied = viewer.has_pending_application || (viewer.is_member && party.requires_approval);
  const applications = usePendingApplications(party.id, applied ? me?.account.id : undefined);

  const visitable =
    party.scope === 'PUBLIC' && (party.status === 'RECRUITING' || party.status === 'ACTIVE');
  const inside = viewer.is_member || viewer.is_visitor || viewer.has_pending_application;
  const joinable = visitable && (!applied || applications.isFetched);
  const pending = applications.data ?? [];
  const spare =
    joinable && own
      ? spareCharacters(party, own).filter(
          ({ id }) => !pending.some(({ character_id }) => character_id === id),
        )
      : undefined;

  const seated = party.slots.flatMap(({ member }) =>
    own?.some(({ id }) => id === member?.character?.id) && member ? [member] : [],
  );
  const leavers = own && leavableCharacters(own, party.slots);
  // 公會房間的管理者不一定是隊長。
  const leader =
    viewer.is_manager && (party.scope === 'PUBLIC' || seated.some(({ role }) => role === 'LEADER'));
  // 隊長只能關閉房間，其他角色從各自的席位移除。
  // 角色清單讀取失敗時先當成隊長，避免讓分身一起離隊。
  const leading = leader || (viewer.is_manager && !known);
  // 角色清單讀取失敗時找不到自己的席位，仍要能離隊。
  const canLeave =
    viewer.is_member &&
    !leading &&
    leavers !== undefined &&
    (leavers.length > 0 || seated.length === 0);

  const occupied = party.slots.filter(({ member }) => member).length;
  const method = joinMethod({
    ...party,
    member_count: occupied,
    slot_count: party.slots.length,
  });
  const state = standing(party, method === 'full');
  const busy = entry.active || exit.isPending || working;
  const ended = party.status === 'CLOSED';
  const managing = viewer.is_manager && !ended;
  const reviewable = managing && party.requires_approval;
  const queue = useApplicationQueue(party.id, reviewable ? me?.account.id : undefined);
  const [reviewing, setReviewing] = useState(false);
  // 失去管理資格就關閉視窗，恢復資格後也不自動開啟。
  if (reviewing && !reviewable) setReviewing(false);
  const canExit = inside && !viewer.is_member && visitable;

  // 換頁或按下的按鈕消失後，焦點移到標題，鍵盤與螢幕閱讀器才知道目前的畫面。
  const heading = useRef<HTMLHeadingElement>(null);
  const title = ended ? copy.ended : inside ? copy.title : roomCopy.detail;
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [title]);
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [state, seated.length, action, closing, reviewing, editing]);

  /** 開始其他操作。編輯視窗還在下載時不再開啟，避免兩個視窗疊在一起。 */
  function start() {
    entry.clear();
    setEditing(undefined);
  }

  function open(next: MemberAction) {
    start();
    setAction(next);
  }

  /** 按下後立即送出，不另外開啟視窗。 */
  async function toggle(send: (target: Parameters<typeof update>[0]) => Promise<unknown>) {
    if (!me) return;
    start();
    setWorking(true);
    try {
      await send({ partyId: party.id, account: me.account.id });
    } catch (error) {
      entry.fail(party.id, error);
    }
    setWorking(false);
  }

  /**
   * 下載期間不停用按鈕，視窗關閉後焦點才能回到按鈕。
   * 開著的分頁在網站更新後會找不到舊的檔案，下載失敗時留在房間頁說明。
   */
  async function edit(next: Editing) {
    entry.clear();
    setEditing(next);
    try {
      const { default: editor } = await import('./room-editor');
      setEditor(() => editor);
    } catch {
      setEditing(undefined);
      entry.report(party.id, editCopy.unavailable);
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      {[exit, close].every(({ isPending, isSuccess }) => !isPending && !isSuccess) && (
        <PartyEvents
          party={party}
          onNotified={(notification) => {
            const text = explain(notification, own ?? []);
            if (text) entry.report(party.id, text);
          }}
        />
      )}
      <div className="flex h-8.5 items-center gap-2.5">
        <h2 ref={heading} tabIndex={-1} className={headingStyle + ' mr-auto outline-none'}>
          {title}
        </h2>
        <Button
          variant="secondary"
          className="enabled:text-title"
          disabled={canExit && (!online || busy || entry.seconds > 0)}
          onClick={() => {
            if (!canExit) {
              (ended ? onHistory : onBack)();
              return;
            }
            entry.clear();
            exit.mutate(undefined, {
              onSuccess: onBack,
              onError: (error) => {
                entry.fail(party.id, error);
              },
            });
          }}
        >
          {canExit ? copy.exit : ended ? copy.history : roomCopy.back}
        </Button>
        {managing && (
          <Button
            variant="secondary"
            className="enabled:text-title"
            disabled={!online || busy || entry.seconds > 0}
            onClick={() => void edit({ name: 'settings' })}
          >
            {editCopy.settings}
          </Button>
        )}
      </div>
      {children}
      <div className="mt-4.25 flex items-center gap-3.25 rounded-[13px] bg-surface p-2.5 lg:mt-5.25 lg:gap-5">
        <RoomThumbnail
          type={party.type}
          className="h-20 w-21.75 shrink-0 lg:h-30 lg:w-41.5 lg:[&_svg]:size-11"
        />
        <div
          className={
            'flex min-h-20 min-w-0 flex-1 flex-col gap-1 lg:min-h-28 ' +
            (ended ? 'justify-center' : 'justify-between')
          }
        >
          <h3 className="font-bold text-title [overflow-wrap:anywhere] lg:text-[21px] lg:leading-7 lg:font-normal">
            {party.title}
          </h3>
          <p className="text-sm [overflow-wrap:anywhere] lg:text-lg">
            {party.target.name}
            {ended
              ? party.closed_at && ' · ' + copy.endedAt(formatSchedule(party.closed_at))
              : ' · ' + departure(party)}
          </p>
          {!ended && (
            <p className="flex flex-wrap items-center gap-2">
              <MethodTag method={method} />
              {state && <span className={tagStyle + ' bg-notice-box text-notice'}>{state}</span>}
              {party.channel !== null && (
                <span className="ml-1.5 text-md font-bold text-notice lg:font-normal">
                  {roomCopy.channel(party.channel)}
                </span>
              )}
            </p>
          )}
        </div>
      </div>
      {!ended && party.note && (
        <p className="mt-3 text-md leading-5.5 [overflow-wrap:anywhere] whitespace-pre-line lg:mt-4">
          {party.note}
        </p>
      )}
      <div className="mt-4 mb-2 flex items-center justify-between gap-3 lg:mt-6 lg:mb-3.5">
        <h3 className="leading-6 font-bold text-title lg:text-[18px] lg:font-normal">
          {roomCopy.members}{' '}
          <span className="ml-1">
            {ended ? occupied : roomCopy.count(occupied, party.slots.length)}
          </span>
        </h3>
        <ReviewEntry
          queue={queue}
          onOpen={() => {
            setEditing(undefined);
            setReviewing(true);
          }}
        />
      </div>
      {ended &&
        party.close_reason !== null &&
        Object.hasOwn(closeReasonCopy, party.close_reason) && (
          <p className="mb-2 text-md text-danger">{closeReasonCopy[party.close_reason]}</p>
        )}
      {/* 還沒進房時，底部的「進入房間」按鈕已經顯示倒數。 */}
      {(entry.failure !== undefined || (inside && entry.seconds > 0)) && (
        <div className="mb-2 flex flex-wrap gap-x-3 text-md text-danger">
          {entry.failure && <p role="alert">{entry.failure.text}</p>}
          {inside && entry.seconds > 0 && <p>{commonCopy.retryIn(entry.seconds)}</p>}
        </div>
      )}
      <SlotList
        party={ended ? { ...party, slots: party.slots.filter(({ member }) => member) } : party}
        jobs={jobs}
        own={own ?? []}
        spare={spare}
        applications={pending}
        canKick={managing && known}
        canRemove={managing && leading}
        canEdit={managing}
        canToggle={managing && leader}
        disabled={!online || busy || entry.seconds > 0}
        onJoin={(slot, characters) => {
          setEditing(undefined);
          entry.joinSlot(party, slot, characters);
        }}
        onAction={open}
        onEdit={(slot) => void edit({ name: 'slot', slot })}
        onToggle={({ id, is_open }) =>
          void toggle((target) => updateSlot(target, id, { is_open: !is_open }))
        }
      />
      {visitable && !inside && (
        <Bottom>
          <Button
            disabled={!online || busy || entry.seconds > 0}
            onClick={() => {
              entry.enter(party.id);
            }}
          >
            {entry.busyId
              ? entryCopy.sending
              : entry.seconds
                ? commonCopy.retryIn(entry.seconds)
                : roomCopy.enter}
          </Button>
        </Bottom>
      )}
      {(canLeave || managing) && (
        <Bottom>
          {canLeave && (
            <Button
              variant="secondary"
              className="enabled:text-title"
              disabled={!online || busy || entry.seconds > 0}
              onClick={() => {
                open({ kind: 'leave', characters: leavers, complete: known });
              }}
            >
              {copy.leave}
            </Button>
          )}
          {managing && (
            <Button
              variant="secondary"
              className="enabled:text-title"
              disabled={!online || busy || entry.seconds > 0}
              onClick={() => {
                start();
                setClosing(true);
              }}
            >
              {copy.close}
            </Button>
          )}
          {managing && (
            <Button
              variant="secondary"
              className="enabled:text-title"
              disabled={!online || busy || entry.seconds > 0}
              onClick={() =>
                void toggle((target) =>
                  update(target, { hidden: party.status !== 'HIDDEN' }, undefined),
                )
              }
            >
              {party.status === 'HIDDEN' ? copy.publish : copy.hide}
            </Button>
          )}
          {managing && (occupied < party.slots.length || party.slots.length < MAX_SLOTS) && (
            <Button
              disabled={!online || busy || entry.seconds > 0}
              onClick={() => void edit({ name: 'vacancies' })}
            >
              {editCopy.vacancies}
            </Button>
          )}
        </Bottom>
      )}
      {closing && !ended && (
        <CloseDialog
          close={close}
          onClosed={onBack}
          onLost={(reason) => {
            setClosing(false);
            entry.report(party.id, reason);
          }}
          onCancel={() => {
            setClosing(false);
          }}
        />
      )}
      {editing && Editor && me && (
        <Editor
          editing={editing}
          party={party}
          account={me.account.id}
          applications={queue.data?.length ?? 0}
          onClose={() => {
            setEditing(undefined);
          }}
          onLost={(reason) => {
            setEditing(undefined);
            entry.report(party.id, reason);
          }}
        />
      )}
      {reviewing && me && (
        <ReviewDialog
          party={party}
          account={me.account.id}
          jobs={jobs}
          queue={queue}
          onClose={() => {
            setReviewing(false);
          }}
        />
      )}
      {action && !ended && me && (
        <MemberDialog
          action={action}
          partyId={party.id}
          account={me.account.id}
          onLeaving={onLeaving}
          onClose={(reason) => {
            setAction(undefined);
            // 視窗開著時收到的通知更明確，例如申請被婉拒，不用一般說明蓋掉。
            if (reason && !entry.failure) entry.report(party.id, reason);
          }}
        />
      )}
    </div>
  );
}

function Bottom({ children }: { children: ReactNode }) {
  return <div className="mt-auto grid auto-cols-fr grid-flow-col gap-2.5 pt-5">{children}</div>;
}
