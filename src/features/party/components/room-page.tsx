import { useQueryClient } from '@tanstack/react-query';
import { LayoutGrid } from 'lucide-react';
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { ApiError, errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { formatSchedule } from '../../../shared/time/schedule';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { useJobClasses } from '../../catalog';
import {
  confirmedMe,
  useKnowsOwnCharacters,
  useMe,
  useOwnCharacters,
  useReadMeState,
} from '../../identity';
import { canLeaveVisit, canManageParty, partyKeys } from '../access';
import { entryCopy, lobbyCopy, roomCopy } from '../copy';
import { PartySubscription } from '../events';
import { closeReasonCopy, editCopy, explain, pageCopy as copy, statusCopy } from '../page-copy';
import { usePartyEvents } from '../page-events';
import { type Operation, useOperation } from '../hooks/use-operation';
import { type PartyEntry, usePartyEntry } from '../hooks/use-party-entry';
import {
  useApplicationQueue,
  useCloseParty,
  useParty,
  usePendingApplications,
} from '../page-queries';
import { usePartyWrites } from '../queries';
import {
  type BlockedRoom,
  departure,
  isPartyLeader,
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

/** 房間頁上開著的視窗。由頁面保存，房間收起時一起關閉。 */
type Dialog =
  | { kind: 'close' | 'review' }
  | { kind: 'edit'; editing: Editing }
  | { kind: 'member'; action: MemberAction };

/** 房間收起、關閉或失去管理權後，視窗是否還能開著。 */
function isAllowed(dialog: Dialog, party: Party) {
  switch (dialog.kind) {
    case 'review':
      return canManageParty(party) && party.requires_approval;
    case 'member':
      return dialog.action.kind === 'leave' || dialog.action.kind === 'withdraw'
        ? party.status !== 'CLOSED'
        : canManageParty(party);
    default:
      return canManageParty(party);
  }
}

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
  const client = useQueryClient();
  const party = useParty(partyId);
  const identity = useMe();
  const me = confirmedMe(identity);
  const account = me?.account.id;
  const readMe = useReadMeState();
  // 身分暫時無法確認時 Room 會卸載，結果未知的離頁操作仍需以原鍵重試。
  const { exit } = usePartyWrites();
  const close = useCloseParty();
  const operation = useOperation<Dialog>(
    me === null ? null : account,
    () => client.getQueryData([...partyKeys.detail(partyId), account]) !== undefined,
  );
  const { dialog, leaving } = operation;
  const [Editor, setEditor] = useState<typeof RoomEditor>();
  const data = me === undefined ? undefined : party.data;
  if (dialog && !(data && isAllowed(dialog, data))) {
    const unsent = !operation.unsettled;
    // 重新確認身分時也會收起，這時操作直接作廢，不說明。
    operation.hide(
      dialog.kind !== 'edit' || !Editor || !me
        ? undefined
        : data
          ? editCopy.stopped(data.status === 'CLOSED', unsent)
          : editCopy.interrupted(unsent),
    );
  } else if (operation.pending && !operation.hidden && !party.data) operation.hide();
  // 撤銷通知或身分核對可能比離開看房、關房的結果早到，確認仍是同一個帳號才回到大廳。
  const went = useRef(false);
  const go = useEffectEvent(() => {
    const current = readMe();
    if (went.current || leaving !== 'done' || !current.ready) return;
    if (current.data?.account.id !== operation.account) return;
    went.current = true;
    onBack();
  });
  useEffect(() => {
    go();
  }, [leaving, me, identity.fetchStatus]);
  const entry = usePartyEntry(stay);
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(party.error, party.errorUpdatedAt));
  const code = party.error instanceof ApiError ? party.error.code : undefined;
  const [signedIn, setSignedIn] = useState(false);
  if (me && !signedIn) setSignedIn(true);
  const [returned] = useState(received);
  /** 最近一次讀到房間時仍在隊的帳號，不含不會被移出的管理者。自己離隊時清除。 */
  const member = useRef<string>(undefined);
  /** 本人確認離隊的房間範圍。重新讀到房間後清除。 */
  const left = useRef<Party['scope']>(undefined);
  const remember = useEffectEvent(() => {
    if (!party.data) return;
    left.current = undefined;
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
    // 離開隱藏的房間後就看不到，不必說明原因。公會房沒有看房身分，離開密碼房後也一樣。
    else if (left.current && (code === 'PARTY_NOT_FOUND' || left.current === 'GUILD')) onBack();
    else if (code === 'PARTY_NOT_FOUND') onBlocked('closed');
    // 只有剛直接開啟網址才主動要求登入。看房途中失去資格、登出或取消登入時都不要求。
    else if (!me && (seen || signedIn || returned)) onBlocked('private');
    else onBlocked(seen ? 'expired' : 'locked');
  });
  useEffect(() => {
    // 離開看房或關房已送出時，由操作的結果決定去向。
    if (blocked && !leaving) leave();
  }, [blocked, leaving]);
  // 等待期間收到的個人通知比操作的結果明確，例如已被踢出，優先顯示。
  const failure = entry.failure?.text ?? (dialog || !me ? undefined : operation.text);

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
    // 離開看房或關房送出後由操作的結果決定去向，等待期間不先變成已關閉的房間。
    if (leaving && (blocked || party.data?.status === 'CLOSED')) return <RoomSkeleton />;
    if (blocked) return null;
    if (party.data) {
      const { scope } = party.data;
      return (
        // 換帳號時重新掛載，離隊視窗等狀態不沿用。
        <Room
          key={me?.account.id}
          party={party.data}
          exit={exit}
          close={close}
          operation={operation}
          Editor={Editor}
          onEditor={setEditor}
          entry={entry}
          failure={failure}
          onBack={onBack}
          onHistory={onHistory}
          onLeaving={() => {
            member.current = undefined;
            left.current = scope;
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
        text={
          <>
            {failure && (
              <p role="alert" className="mb-2 text-danger">
                {failure}
              </p>
            )}
            <p role="alert">{party.error ? errorMessage(party.error) : lobbyCopy.unavailable}</p>
          </>
        }
      >
        {back}
        {reload}
      </Notice>
    );
  }

  return (
    <>
      {party.dataUpdatedAt > 0 && !leaving && (
        <PartyEvents partyId={partyId} account={me?.account.id} party={party.data} entry={entry} />
      )}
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

/** 房間的即時更新。離開房間期間卸載，不因資格消失而重讀即將離開的畫面。 */
function PartyEvents({
  account,
  partyId,
  party,
  entry,
}: {
  account: string | undefined;
  partyId: string;
  party: Party | undefined;
  entry: PartyEntry;
}) {
  const own = useOwnCharacters();
  const { guild, subscription, refresh } = usePartyEvents(partyId, party, (notification) => {
    if (!account) return;
    const text = explain(notification, own ?? []);
    if (text) entry.report(partyId, text);
  });
  const target = { account, partyId, onJoined: () => void refresh() };
  return (
    <>
      {guild && <PartySubscription key={guild} guild={guild} {...target} />}
      {subscription && <PartySubscription key={subscription} {...target} />}
    </>
  );
}

function Room({
  party,
  exit,
  close,
  operation,
  Editor,
  onEditor,
  entry,
  failure,
  onBack,
  onHistory,
  onLeaving,
  children,
}: {
  party: Party;
  exit: ReturnType<typeof usePartyWrites>['exit'];
  close: ReturnType<typeof useCloseParty>;
  operation: ReturnType<typeof useOperation<Dialog>>;
  /** 編輯視窗，第一次開啟時才下載。 */
  Editor: typeof RoomEditor | undefined;
  onEditor: (editor: () => typeof RoomEditor) => void;
  entry: PartyEntry;
  failure: string | undefined;
  onBack: () => void;
  onHistory: () => void;
  /** 本人確認離隊，送出前呼叫。 */
  onLeaving: () => void;
  children: ReactNode;
}) {
  const { viewer } = party;
  const online = useOnline();
  const me = confirmedMe(useMe());
  const own = useOwnCharacters();
  const known = useKnowsOwnCharacters();
  const { data: jobs } = useJobClasses();
  const { update, updateSlot } = usePartyWrites();
  const { dialog, run } = operation;
  // 入隊後其他角色仍可申請，這時 has_pending_application 固定為 false。
  const applied = viewer.has_pending_application || (viewer.is_member && party.requires_approval);
  const applications = usePendingApplications(party.id, applied ? me?.account.id : undefined);

  const opened = party.status === 'RECRUITING' || party.status === 'ACTIVE';
  const inside = viewer.is_member || viewer.is_visitor || viewer.has_pending_application;
  // 公會房沒有看房身分，成員直接從空位加入。
  const visitable = opened && party.scope === 'PUBLIC' && !inside;
  const joinable = opened && (!applied || applications.isFetched);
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
  const leader = isPartyLeader(party, own);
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
  const busy = entry.active || operation.pending === true;
  const ended = party.status === 'CLOSED';
  const managing = canManageParty(party);
  const reviewable = managing && party.requires_approval;
  const queue = useApplicationQueue(party.id, reviewable ? me?.account.id : undefined);
  const canExit = canLeaveVisit(party);
  // 還沒進房時，底部的「進入房間」按鈕已經顯示倒數。
  const waiting = entry.seconds > 0 && !visitable;
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function leavingTarget(account: string) {
    return { partyId: party.id, account, live: () => mounted.current, onSend: operation.onLeaving };
  }

  // 換頁或按下的按鈕消失後，焦點移到標題，鍵盤與螢幕閱讀器才知道目前的畫面。
  const heading = useRef<HTMLHeadingElement>(null);
  const title = ended ? copy.ended : inside ? copy.title : roomCopy.detail;
  useEffect(() => {
    // 房間重新顯示時可能正在輸入聊天訊息，不移走焦點。
    if (!document.activeElement?.matches('input, textarea'))
      heading.current?.focus({ preventScroll: true });
  }, [title]);
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [state, seated.length, dialog]);

  /** 同一個畫面只說明最近一次操作的結果。 */
  function open(next: Dialog) {
    entry.clear();
    operation.open(next);
  }
  /** 開始不需要視窗的操作。編輯視窗還在下載時不再開啟，避免疊在一起。 */
  function start() {
    entry.clear();
    operation.close();
  }

  /** 按下後立即送出，不另外開啟視窗。 */
  function toggle(send: (target: Parameters<typeof update>[0]) => Promise<unknown>) {
    if (!me) return;
    start();
    const target = { partyId: party.id, account: me.account.id };
    void run({ send: () => send(target), done: () => editCopy.saved });
  }

  /**
   * 下載期間不停用按鈕，視窗關閉後焦點才能回到按鈕。
   * 開著的分頁在網站更新後會找不到舊的檔案，下載失敗時留在房間頁說明。
   */
  async function edit(editing: Editing) {
    const next: Dialog = { kind: 'edit', editing };
    open(next);
    try {
      const { default: editor } = await import('./room-editor');
      onEditor(() => editor);
    } catch {
      operation.dismiss(next, editCopy.unavailable);
    }
  }

  return (
    <div className="flex min-h-full flex-col">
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
            if (!me) return;
            start();
            const target = leavingTarget(me.account.id);
            void run({ send: () => exit(target), leaves: true });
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
          disabled={busy}
          onOpen={() => {
            open({ kind: 'review' });
          }}
        />
      </div>
      {ended &&
        party.close_reason !== null &&
        Object.hasOwn(closeReasonCopy, party.close_reason) && (
          <p className="mb-2 text-md text-danger">{closeReasonCopy[party.close_reason]}</p>
        )}
      {(failure !== undefined || waiting) && (
        <div className="mb-2 flex flex-wrap gap-x-3 text-md text-danger">
          {failure !== undefined && <p role="alert">{failure}</p>}
          {waiting && <p>{commonCopy.retryIn(entry.seconds)}</p>}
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
          start();
          entry.joinSlot(party, slot, characters);
        }}
        onAction={(action) => {
          open({ kind: 'member', action });
        }}
        onEdit={(slot) => void edit({ name: 'slot', slot })}
        onToggle={({ id, is_open }) => {
          toggle((target) => updateSlot(target, id, { is_open: !is_open }));
        }}
      />
      {visitable && (
        <Bottom>
          <Button
            disabled={!online || busy || entry.seconds > 0}
            onClick={() => {
              start();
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
                open({
                  kind: 'member',
                  action: { kind: 'leave', characters: leavers },
                });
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
                open({ kind: 'close' });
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
              onClick={() => {
                toggle((target) =>
                  update(target, { hidden: party.status !== 'HIDDEN' }, undefined),
                );
              }}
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
      {dialog && me && (
        <RoomDialog
          dialog={dialog}
          party={party}
          account={me.account.id}
          operation={operation}
          Editor={Editor}
          jobs={jobs}
          queue={queue}
          onClosing={() => close(leavingTarget(me.account.id))}
          onLeaving={onLeaving}
        />
      )}
    </div>
  );
}

function RoomDialog({
  dialog,
  Editor,
  jobs,
  queue,
  onClosing,
  onLeaving,
  ...props
}: {
  dialog: Dialog;
  party: Party;
  account: string;
  operation: Operation;
  Editor: typeof RoomEditor | undefined;
  jobs: ReturnType<typeof useJobClasses>['data'];
  queue: ReturnType<typeof useApplicationQueue>;
  onClosing: () => Promise<void>;
  onLeaving: () => void;
}) {
  switch (dialog.kind) {
    case 'close':
      return <CloseDialog operation={props.operation} send={onClosing} />;
    case 'review':
      return <ReviewDialog {...props} jobs={jobs} queue={queue} />;
    case 'edit':
      return (
        Editor && (
          <Editor {...props} editing={dialog.editing} applications={queue.data?.length ?? 0} />
        )
      );
    case 'member':
      return (
        <MemberDialog
          action={dialog.action}
          partyId={props.party.id}
          account={props.account}
          operation={props.operation}
          onLeaving={onLeaving}
        />
      );
  }
}

function Bottom({ children }: { children: ReactNode }) {
  return <div className="mt-auto grid auto-cols-fr grid-flow-col gap-2.5 pt-5">{children}</div>;
}
