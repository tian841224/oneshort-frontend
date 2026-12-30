import {
  type ComponentProps,
  Fragment,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { errorMessage, isRetryable } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { formatDay } from '../../../shared/time/schedule';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { FlashNotice } from '../../../shared/ui/flash-notice';
import { type useMe, useRequestIdentity } from '../../identity';
import { notificationCopy as copy } from '../copy';
import { notificationContent } from '../notification-content';
import { bellCopy } from '../notification-copy';
import {
  useNotifications,
  useNotificationWrites,
  useRereadNotifications,
} from '../notification-list/queries';
import { NotificationFrame, NotificationMessage, NotificationSkeleton } from './notification-frame';
import { RetryButton } from '../../../shared/ui/retry-button';
import { NotificationRow } from './notification-row';

/** 離清單底部不到這個距離時讀取下一頁，單位為 px。 */
const NEAR_END = 200;

export interface NotificationPanelProps {
  me: ReturnType<typeof useMe>;
  /** 後端的未讀數，可能包含清單略過的通知。 */
  unread: number;
  /** 確認能不能進房，不能時回傳要顯示的原因。 */
  checkParty: (partyId: string, account: string) => Promise<string | undefined>;
  onEnterParty: (partyId: string) => void;
}

/** 通知清單。未登入時引導登入，身分讀不到時不讀取，也不顯示先前帳號的清單。 */
export function NotificationPanel({ me, ...props }: NotificationPanelProps) {
  const requestIdentity = useRequestIdentity();
  const { data, isError, fetchStatus, refetch } = me;
  if (data && !isError)
    return <Notifications key={data.account.id} account={data.account.id} {...props} />;
  return (
    <NotificationFrame>
      {data === null && !isError ? (
        <NotificationMessage text={copy.signIn}>
          <Button
            onClick={() => {
              requestIdentity();
            }}
          >
            {copy.login}
          </Button>
        </NotificationMessage>
      ) : isError || fetchStatus === 'paused' ? (
        <NotificationFailure query={me} onRetry={refetch} />
      ) : (
        <NotificationSkeleton />
      )}
    </NotificationFrame>
  );
}

function Notifications({
  account,
  unread,
  checkParty,
  onEnterParty,
}: Omit<NotificationPanelProps, 'me'> & { account: string }) {
  const online = useOnline();
  const list = useNotifications(account);
  const { read, readAll, clear, seconds } = useNotificationWrites(account);
  const reread = useRereadNotifications();
  const [notice, setNotice] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** 最近一次點選。等待確認房間期間又點選其他通知，或已收起通知時，先前的結果不再處理。 */
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );

  const items = list.data?.flatMap((item) => {
    const content = notificationContent(item);
    return content ? [{ ...item, ...content }] : [];
  });
  type Item = NonNullable<typeof items>[number];

  const canLoadMore = list.hasNextPage && !list.isFetching && !list.isError;
  function loadMore() {
    const { scrollHeight = 0, scrollTop = 0, clientHeight = 0 } = box.current ?? {};
    if (canLoadMore && scrollHeight - scrollTop - clientHeight < NEAR_END)
      void list.fetchNextPage();
  }
  // 略過不認得的通知後可能填不滿畫面，這時不會有捲動事件，因此每次讀完也檢查。
  const fill = useEffectEvent(loadMore);
  useEffect(() => {
    if (canLoadMore) fill();
  }, [canLoadMore]);

  async function open({ id, read_at, partyId }: Item) {
    const turn = ++latest.current;
    setNotice(online ? undefined : commonCopy.offline);
    if (!online) return;
    // 沒有成功也不影響查看，不另外提示。
    if (!read_at && !seconds) read.mutate(id);
    if (!partyId) return;
    const reason = await checkParty(partyId, account);
    if (turn !== latest.current) return;
    if (reason) setNotice(reason);
    else onEnterParty(partyId);
  }

  // 批次操作可能要等前一筆已讀完成。點下時就停用，不等佇列開始執行。
  const [busy, setBusy] = useState(false);
  function run(action: typeof readAll) {
    setBusy(true);
    setNotice(undefined);
    // 送出後按鈕會停用或消失，先移到標題，鍵盤操作才不會離開通知。
    heading.current?.focus({ preventScroll: true });
    action.mutate(undefined, {
      onError: (error) => {
        setNotice(errorMessage(error));
      },
      onSettled: () => {
        setBusy(false);
      },
    });
  }

  const actions = items && (items.length > 0 || unread > 0) && (
    <div className="flex gap-2.5 lg:gap-0">
      {seconds > 0 ? (
        <Action disabled>{commonCopy.retryIn(seconds)}</Action>
      ) : (
        <>
          <Action
            disabled={!online || busy || unread === 0}
            onClick={() => {
              run(readAll);
            }}
          >
            {copy.readAll}
          </Action>
          <Action
            disabled={!online || busy}
            onClick={() => {
              run(clear);
            }}
          >
            {copy.clear}
          </Action>
        </>
      )}
    </div>
  );
  // 清單讀不到時，未讀數通常也讀不到，而且不會再自動重讀。
  const retry = () => (list.nextPageFailed ? list.fetchNextPage() : reread());

  function content() {
    if (!items?.length) {
      if (list.isError || (list.isPending && list.fetchStatus === 'paused'))
        return <NotificationFailure query={list} onRetry={retry} />;
      if (list.isPending || list.hasNextPage) return <NotificationSkeleton />;
      return <NotificationMessage text={copy.empty} />;
    }
    let previous: string | undefined;
    const days = items.reduce<{ day: string; items: Item[] }[]>((groups, item) => {
      const day = formatDay(item.created_at);
      if (day === previous) groups.at(-1)?.items.push(item);
      else groups.push({ day, items: [item] });
      previous = day;
      return groups;
    }, []);
    return (
      <div
        ref={box}
        role="group"
        aria-label={copy.list}
        onScroll={loadMore}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-lg:-mx-4 max-lg:px-4 max-lg:pb-4 lg:p-2"
      >
        {list.isError && !list.nextPageFailed && (
          <Failed text={copy.outdated}>
            <RetryButton query={list} onRetry={retry} />
          </Failed>
        )}
        {days.map(({ day, items }) => (
          <Fragment key={day}>
            <h3 className="mt-3.5 mb-2 text-sm leading-5 font-bold text-muted lg:mb-0 lg:px-2.5 lg:pb-1.5 lg:first:mt-1.5">
              {day}
            </h3>
            <ul className="grid grid-cols-1 gap-2 lg:gap-1">
              {items.map((item) => (
                <NotificationRow key={item.id} item={item} onOpen={() => void open(item)} />
              ))}
            </ul>
          </Fragment>
        ))}
        {list.isFetchingNextPage && (
          <p className="py-4 text-center text-md text-muted">{copy.loadingMore}</p>
        )}
        {list.nextPageFailed && (
          <Failed text={copy.moreFailed}>
            <RetryButton query={list} onRetry={retry} />
          </Failed>
        )}
      </div>
    );
  }

  return (
    <NotificationFrame heading={heading} actions={actions}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {content()}
        <FlashNotice
          text={notice}
          onEnd={() => {
            setNotice(undefined);
          }}
          className="inset-x-0 top-0.5 mx-auto w-72.5 max-w-full text-md lg:top-2 lg:w-65"
        />
      </div>
    </NotificationFrame>
  );
}

function Action({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick?: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-11 shrink-0 rounded-entry px-3 text-md font-bold whitespace-nowrap disabled:opacity-60 max-lg:bg-secondary max-lg:text-title max-lg:disabled:text-muted lg:rounded-action lg:px-2.5 lg:text-accent lg:enabled:hover:underline lg:disabled:text-muted"
    >
      {children}
    </button>
  );
}

function Failed({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="mt-3.5 flex items-center justify-between gap-3 lg:px-2.5 lg:pb-1.5">
      <p role="alert" className="text-md text-danger">
        {text}
      </p>
      {children}
    </div>
  );
}

/** 讀取失敗，或離線而沒有內容。 */
function NotificationFailure({ query, onRetry }: ComponentProps<typeof RetryButton>) {
  const { error } = query;
  return (
    <NotificationMessage
      failed
      text={error && !isRetryable(error) ? errorMessage(error) : bellCopy.failed}
    >
      <RetryButton query={query} onRetry={onRetry} />
    </NotificationMessage>
  );
}
