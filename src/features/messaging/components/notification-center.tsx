import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOnline } from '../../../shared/ui/connectivity';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import { useOutside } from '../../../shared/ui/use-outside';
import { useMe } from '../../identity';
import { bellCopy as copy } from '../notification-copy';
import { useNotificationEvents, useUnreadCount } from '../notifications';
import { Count } from './count';
import { NotificationFrame, NotificationMessage, NotificationSkeleton } from './notification-frame';
import { RetryButton } from '../../../shared/ui/retry-button';
import type { NotificationPanelProps } from './notification-panel';

type Entry = Pick<NotificationPanelProps, 'checkParty' | 'onEnterParty'>;

/** 未讀數與通知清單。桌機由頂列的鈴鐺展開，手機在「通知」分頁顯示。 */
export function NotificationCenter({
  tab,
  pane,
  checkParty,
  onEnterParty,
}: Entry & {
  /** 手機「通知」分頁顯示未讀數的位置。 */
  tab: HTMLElement | null;
  /** 手機選取「通知」時的內容區，其他時候為 null。 */
  pane: HTMLElement | null;
}) {
  const me = useMe();
  // 身分重讀失敗時仍留著先前的帳號，可能已經換人，因此不顯示它的未讀數。
  const unread = useUnreadCount(me.isSuccess ? me.data?.account.id : undefined);
  useNotificationEvents();
  const isDesktop = useIsDesktop();
  const [expanded, setExpanded] = useState(false);
  if (expanded && !isDesktop) setExpanded(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelBox = useRef<HTMLElement>(null);
  const id = useId();
  useOutside(root, expanded, (target, event) => {
    // 登入與閒置確認等視窗會疊在上面，關閉後要能回到通知。
    if (target.closest('dialog')) return;
    // 鍵盤移不到 tabindex 為 -1 的元素，這是頁面自己移動焦點，例如房間讀完時移到標題。
    // 使用者還在看通知，因此留在原本的位置。
    if (event instanceof FocusEvent && target.matches('[tabindex="-1"]')) {
      const { relatedTarget: from } = event;
      const kept = from instanceof HTMLElement && root.current?.contains(from);
      (kept ? from : panelBox.current)?.focus({ preventScroll: true });
      return;
    }
    setExpanded(false);
  });

  function dismiss() {
    setExpanded(false);
    trigger.current?.focus({ preventScroll: true });
  }

  // 按下的按鈕消失後，焦點可能落到頁面最外層，因此在整頁監聽。有視窗疊在上面時只關閉視窗。
  const escape = useEffectEvent(({ key, target }: KeyboardEvent) => {
    if (key !== 'Escape' || !(target instanceof Node)) return;
    const lost = target === document.body && !document.querySelector('dialog[open]');
    if (lost || root.current?.contains(target)) dismiss();
  });
  useEffect(() => {
    if (!expanded) return;
    function onKeyDown(event: KeyboardEvent) {
      escape(event);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const count = (
    <Count
      tone="mention"
      count={unread}
      label={copy.unread(unread)}
      className="h-4.5 min-w-4.5 text-[11px]"
    />
  );
  const panel = {
    me,
    unread,
    checkParty,
    onEnterParty: (partyId: string) => {
      dismiss();
      onEnterParty(partyId);
    },
  };
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {unread > 0 && copy.updated(unread)}
      </p>
      {!isDesktop && tab && createPortal(count, tab)}
      {!isDesktop &&
        pane &&
        createPortal(
          <section aria-label={copy.title} className="flex h-full flex-col">
            <PanelLoader {...panel} />
          </section>,
          pane,
        )}
      {isDesktop && (
        <div ref={root} className="relative">
          <button
            ref={trigger}
            type="button"
            aria-expanded={expanded}
            aria-controls={expanded ? id : undefined}
            className="relative grid size-11 place-items-center rounded-lg text-body hover:text-title aria-expanded:bg-selected aria-expanded:text-accent"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setExpanded(!expanded);
            }}
          >
            <Bell size={20} aria-hidden="true" />
            <span className="sr-only">{copy.title}</span>
            <span className="absolute top-0.75 left-6">{count}</span>
          </button>
          {expanded && (
            <section
              ref={panelBox}
              id={id}
              aria-label={copy.title}
              // 按到空白處時焦點留在這裡，頁面才不會把焦點移走而收起通知。
              tabIndex={-1}
              className="absolute top-full right-0 z-20 mt-3 flex max-h-[min(40rem,calc(100dvh-var(--topbar-height)-var(--safe-top)-var(--safe-bottom)-1rem))] w-98 flex-col overflow-hidden rounded-xl border border-menu-border bg-menu shadow-lg"
            >
              <PanelLoader {...panel} />
            </section>
          )}
        </div>
      )}
    </>
  );
}

/** 打開通知時才下載清單。開著的分頁在網站更新後會找不到舊的檔案，下載失敗時說明並可重試。 */
function PanelLoader(props: NotificationPanelProps) {
  const online = useOnline();
  const download = useQuery({
    queryKey: ['notification-panel'],
    queryFn: async () => (await import('./notification-panel')).NotificationPanel,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const { data: Panel, isError, refetch } = download;
  if (Panel) return <Panel {...props} />;
  return (
    <NotificationFrame>
      {isError || !online ? (
        <NotificationMessage failed text={online ? copy.unavailable : copy.failed}>
          <RetryButton query={download} onRetry={refetch} />
        </NotificationMessage>
      ) : (
        <NotificationSkeleton />
      )}
    </NotificationFrame>
  );
}
