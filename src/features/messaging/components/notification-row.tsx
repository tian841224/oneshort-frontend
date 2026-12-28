import type { components } from '../../../contract/openapi.gen';
import { formatTime } from '../../../shared/time/schedule';
import { notificationCopy as copy } from '../copy';
import type { NotificationContent } from '../notification-content';

/** 一則通知，整列都可以點選。 */
export function NotificationRow({
  item: { icon: Icon, text, place, created_at, read_at },
  onOpen,
}: {
  item: NotificationContent &
    Pick<components['schemas']['MessagingNotificationItem'], 'created_at' | 'read_at'>;
  onOpen: () => void;
}) {
  const unread = !read_at;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={
          'flex min-h-17 w-full items-center gap-3 rounded-row px-3 py-2.5 text-left lg:min-h-0 lg:rounded-action lg:px-2.5 lg:py-2.25 ' +
          (unread
            ? 'bg-surface font-bold text-title lg:bg-secondary/50 lg:hover:bg-secondary'
            : 'text-body max-lg:inset-ring max-lg:inset-ring-surface lg:hover:bg-secondary/50')
        }
      >
        <span
          aria-hidden="true"
          className={
            'relative grid size-9.5 shrink-0 place-items-center rounded-row lg:size-9 ' +
            (unread ? 'bg-badge text-badge-text' : 'bg-secondary text-muted')
          }
        >
          <Icon className="size-4.75 lg:size-4.5" />
          {unread && (
            <span className="absolute -top-0.5 -right-0.5 box-content size-2.5 rounded-full border-2 border-surface bg-primary lg:-top-0.75 lg:-right-0.75 lg:size-2.25" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          {unread && <span className="sr-only">{copy.unread}</span>}
          <span className="block text-md leading-5.5 wrap-anywhere lg:leading-5.25">{text}</span>
          <span className="mt-0.5 flex gap-1.5 text-sm leading-5 font-normal text-muted lg:mt-0">
            {place && (
              <>
                <span className="truncate">{place}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <time dateTime={created_at} className="shrink-0">
              {formatTime(created_at)}
            </time>
          </span>
        </span>
      </button>
    </li>
  );
}
