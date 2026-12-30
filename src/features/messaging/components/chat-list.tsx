import { Castle, MessagesSquare, Users } from 'lucide-react';
import { chatCopy as copy } from '../copy';
import { Count } from './count';

export interface ChatEntry {
  /** 選取對話用的識別值，公會依入會時間區分，大廳為 undefined。 */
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
    <div className="-mx-4 shrink-0 px-4 pb-1.5 max-lg:-mt-2 max-lg:overflow-x-auto lg:-mx-6 lg:max-h-2/5 lg:overflow-y-auto lg:px-6">
      <p aria-hidden="true" className="pb-1.5 text-sm leading-5 text-muted max-lg:hidden">
        {copy.rooms}
      </p>
      <ul aria-label={copy.rooms} className="max-lg:flex max-lg:w-max max-lg:gap-1">
        {entries.map(({ id, title, unread, mentions }) => {
          const Icon = id?.startsWith('guild:') ? Castle : id ? Users : MessagesSquare;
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
                <span className="flex min-w-0 flex-1 items-center gap-1.5 max-lg:h-10 max-lg:rounded-entry max-lg:px-3 max-lg:group-aria-current:bg-selected lg:gap-3">
                  <Icon size={16} aria-hidden="true" className="shrink-0" />
                  <span className="truncate text-left max-lg:max-w-42 lg:flex-1">{title}</span>
                  {/* 隊伍名稱可能以數字結尾，沒有分隔會和則數讀成同一個數字。 */}
                  <Count
                    tone="mention"
                    count={mentions}
                    label={'，' + copy.mentions(mentions)}
                    className="h-5 min-w-5 text-xs"
                  />
                  <Count
                    count={unread}
                    label={'，' + copy.unread(unread)}
                    className="h-5 min-w-5 text-xs"
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
