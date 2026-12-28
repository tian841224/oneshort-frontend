import type { UseQueryResult } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { errorMessage, isRetryable, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import { bellCopy as copy } from '../notification-copy';

type Query = Pick<UseQueryResult, 'error' | 'errorUpdatedAt' | 'isFetching'>;

/** 通知的標題與操作，下方是可以捲動的內容。 */
export function NotificationFrame({
  heading: outer,
  actions,
  children,
}: {
  heading?: RefObject<HTMLHeadingElement | null>;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const inner = useRef<HTMLHeadingElement>(null);
  const heading = outer ?? inner;
  useEffect(() => {
    // 重試成功或登入後，按下的按鈕已經移除，鍵盤操作要能從通知繼續。
    if (isDesktop && document.activeElement === document.body)
      heading.current?.focus({ preventScroll: true });
  });
  return (
    <>
      <div className="flex min-h-11 shrink-0 items-center justify-between gap-3 lg:min-h-13 lg:border-b lg:border-divider lg:pr-2 lg:pl-4.5">
        <h2
          ref={heading}
          tabIndex={-1}
          className="shrink-0 text-xl leading-9 font-bold text-title lg:text-base lg:leading-6"
        >
          {isDesktop ? copy.title : copy.page}
        </h2>
        {actions}
      </div>
      {children}
    </>
  );
}

/** 沒有清單可以顯示時的說明，附上接下來可以做的操作。 */
export function NotificationMessage({
  text,
  failed = false,
  children,
}: {
  text: string;
  failed?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 text-center text-md leading-5.5 max-lg:mt-4 max-lg:rounded-xl max-lg:bg-surface max-lg:py-16 lg:pt-11 lg:pb-12">
      <Bell aria-hidden="true" className="size-9 text-muted lg:size-8" />
      <p role={failed ? 'alert' : undefined} className={failed ? 'text-danger' : 'text-title'}>
        {text}
      </p>
      {children}
    </div>
  );
}

/** 被限流時倒數，離線時不能重試。 */
export function RetryButton({ query, onRetry }: { query: Query; onRetry: () => unknown }) {
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(query.error, query.errorUpdatedAt));
  return (
    <Button
      variant="secondary"
      disabled={!online || query.isFetching || seconds > 0}
      onClick={() => void onRetry()}
    >
      {seconds ? commonCopy.retryIn(seconds) : commonCopy.retry}
    </Button>
  );
}

/** 讀取失敗，或離線而沒有內容。 */
export function NotificationFailure({ query, onRetry }: { query: Query; onRetry: () => unknown }) {
  const { error } = query;
  return (
    <NotificationMessage
      failed
      text={error && !isRetryable(error) ? errorMessage(error) : copy.failed}
    >
      <RetryButton query={query} onRetry={onRetry} />
    </NotificationMessage>
  );
}

export function NotificationSkeleton() {
  return (
    <div
      aria-busy="true"
      className="grid min-h-0 animate-pulse gap-2 overflow-hidden max-lg:mt-4 lg:p-2"
    >
      <p className="sr-only">{copy.loading}</p>
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="flex h-17 items-center gap-3 rounded-row px-3 max-lg:bg-surface lg:h-14 lg:px-2.5"
        >
          <div className="size-9.5 shrink-0 rounded-row bg-secondary lg:size-9" />
          <div className="grid flex-1 gap-2.5">
            <div className="h-3.5 w-3/5 rounded-sm bg-secondary" />
            <div className="h-2.75 w-2/5 rounded-sm bg-secondary" />
          </div>
        </div>
      ))}
    </div>
  );
}
