import { Bell } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import { bellCopy as copy } from '../notification-copy';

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
      <div className="notification-heading">
        <h2 ref={heading} tabIndex={-1}>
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
    <div className="notification-message">
      <Bell aria-hidden="true" />
      <p role={failed ? 'alert' : undefined} className={failed ? 'text-danger' : 'text-title'}>
        {text}
      </p>
      {children}
    </div>
  );
}

export function NotificationSkeleton() {
  return (
    <div aria-busy="true" className="notification-skeleton animate-pulse">
      <p className="sr-only">{copy.loading}</p>
      {Array.from({ length: 8 }, (_, index) => (
        <div aria-hidden="true" key={index}>
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}
