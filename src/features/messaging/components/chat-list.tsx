import { MessagesSquare, Users } from 'lucide-react';
import { chatCopy as copy } from '../copy';

export interface ChatEntry {
  /** 隊伍編號，大廳聊天為 undefined。 */
  id: string | undefined;
  title: string;
  /** 未讀則數。 */
  unread: number;
  /** 未讀中 tag 自己的則數。 */
  mentions: number;
}

/** 切換聊天室的清單，在聊天的上方。桌機直排，手機橫排成一列。 */
export function ChatList({
  entries,
  selected,
  onSelect,
}: {
  entries: ChatEntry[];
  selected: string | undefined;
  onSelect: (id: string | undefined) => void;
}) {
  return (
    <div className="-mx-4 shrink-0 border-b border-divider px-4 pb-1.5 max-lg:-mt-2 max-lg:overflow-x-auto lg:-mx-6 lg:max-h-2/5 lg:overflow-y-auto lg:px-6 lg:pb-4">
      <p aria-hidden="true" className="pb-1.5 text-sm leading-5 text-muted max-lg:hidden">
        {copy.rooms}
      </p>
      <ul aria-label={copy.rooms} className="max-lg:flex max-lg:w-max max-lg:gap-1">
        {entries.map(({ id, title, unread, mentions }) => {
          const Icon = id ? Users : MessagesSquare;
          const current = id === selected;
          return (
            <li key={id ?? copy.lobby}>
              <button
                type="button"
                aria-current={current || undefined}
                onClick={() => {
                  onSelect(id);
                }}
                className={
                  'group flex h-11 items-center text-sm font-bold lg:relative lg:w-full lg:gap-3 lg:rounded-lg lg:pr-3 lg:pl-4 lg:text-md ' +
                  (current
                    ? 'text-accent lg:bg-selected lg:before:absolute lg:before:inset-y-2 lg:before:left-0 lg:before:w-0.75 lg:before:rounded-full lg:before:bg-accent'
                    : 'text-body')
                }
              >
                <Icon size={18} aria-hidden="true" className="shrink-0 max-lg:hidden" />
                <span className="flex min-w-0 flex-1 items-center gap-1.5 max-lg:h-8.5 max-lg:rounded-entry max-lg:px-3 max-lg:group-aria-current:bg-selected">
                  <span className="truncate text-left max-lg:max-w-42 lg:flex-1">{title}</span>
                  <Count of="mentions" count={mentions} className="h-5 min-w-5 text-xs" />
                  <Count of="unread" count={unread} className="h-5 min-w-5 text-xs" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Count({
  of,
  count,
  className,
}: {
  of: 'unread' | 'mentions';
  count: number;
  className: string;
}) {
  if (!count) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className={
          'grid shrink-0 place-items-center rounded-full px-1 font-bold ' +
          (of === 'mentions' ? 'bg-mention text-on-mention ' : 'bg-primary text-on-primary ') +
          className
        }
      >
        {count > 99 ? '99+' : count}
      </span>
      <span className="sr-only">{copy[of](count)}</span>
    </>
  );
}
