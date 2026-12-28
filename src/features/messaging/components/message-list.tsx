import { ArrowDown } from 'lucide-react';
import {
  Fragment,
  memo,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { formatDay, formatTime } from '../../../shared/time/schedule';
import { Initial } from '../../../shared/ui/initial';
import { catalogName, useJobClasses } from '../../catalog';
import type { OwnCharacter } from '../../identity';
import { chatCopy as copy } from '../copy';
import type { Pending } from '../hooks/use-outbox';
import { type ChatMessage, isListed } from '../rules';

/** 捲動位置離最下方不到這個距離時，視為正在看最新的訊息，單位為 px。 */
const NEAR_BOTTOM = 24;

/** 記憶化後，輸入文字時不必重新繪製整份清單。 */
export const MessageList = memo(function MessageList({
  label,
  roles,
  messages,
  own,
  pending,
  limited,
  tagged,
  onTag,
}: {
  label: string;
  /** 名稱旁顯示等級與職業。 */
  roles: boolean;
  /** 讀取失敗而沒有內容時為 undefined。 */
  messages: ChatMessage[] | undefined;
  own: OwnCharacter[] | undefined;
  pending: Pending[];
  /** 還在倒數，被拒的訊息尚未重送。 */
  limited: boolean;
  /** 輸入框正在 tag 發言者的訊息。 */
  tagged: string | undefined;
  /** 點選其他人的訊息。 */
  onTag: (message: ChatMessage) => void;
}) {
  const { data: jobs } = useJobClasses();
  function role({ level, job_class_id }: ChatMessage['sender']) {
    return roles ? copy.role(level, catalogName(jobs, job_class_id)) : undefined;
  }
  const isOwn = (character: string | undefined) => own?.some(({ id }) => id === character) ?? false;
  let day: string | undefined;
  return (
    <Scroller label={label} latest={messages?.at(-1)?.message_id} sent={pending.at(-1)?.id}>
      {messages?.length === 0 && pending.length === 0 && (
        <p className="text-md text-muted">{copy.empty}</p>
      )}
      <ul className="grid gap-4.5">
        {messages?.map((message) => {
          const { message_id, sender, created_at, body, mention } = message;
          const previous = day;
          day = formatDay(created_at);
          return (
            <Fragment key={message_id}>
              {day !== previous && (
                <li className="text-center text-sm leading-5 text-muted">
                  <span>{day}</span>
                </li>
              )}
              <Row
                sender={sender}
                role={role(sender)}
                own={isOwn(sender.id)}
                body={body}
                mention={mention}
                mentioned={isOwn(mention?.id)}
                tagged={message_id === tagged}
                onTag={() => {
                  onTag(message);
                }}
              >
                <time dateTime={created_at}>{formatTime(created_at)}</time>
              </Row>
            </Fragment>
          );
        })}
        {pending.map((item) => {
          const unsent = item.limited && limited;
          // 廣播或重讀的紀錄可能比結果先抵達，這時只顯示列表中的那一則。
          if (!unsent && messages && isListed(messages, item)) return null;
          return (
            <Row
              key={item.id}
              sender={item.sender}
              role={role(item.sender)}
              own
              body={item.body}
              mention={item.tag}
              faded={!unsent}
            >
              {unsent ? (
                <span className="text-danger">{copy.unsent}</span>
              ) : (
                <span>{copy.sending}</span>
              )}
            </Row>
          );
        })}
      </ul>
    </Scroller>
  );
});

function Row({
  sender,
  role,
  own,
  body = '',
  mention,
  mentioned = false,
  tagged = false,
  faded = false,
  onTag,
  children,
}: {
  sender: ChatMessage['sender'];
  /** 等級與職業。 */
  role: string | undefined;
  own: boolean;
  body: string | undefined;
  /** 訊息 tag 的人。 */
  mention: ChatMessage['mention'];
  /** tag 了自己。 */
  mentioned?: boolean;
  /** 輸入框正在 tag 這則訊息的發言者。 */
  tagged?: boolean;
  /** 傳送中。 */
  faded?: boolean;
  /** 還沒有結果的訊息不能點選。 */
  onTag?: () => void;
  /** 時間或傳送狀態。 */
  children: ReactNode;
}) {
  const canTag = !own && onTag !== undefined;
  function tag({ detail }: MouseEvent) {
    // 以滑鼠選取文字時不算點選。鍵盤操作的 detail 為 0。
    if (detail === 0 || window.getSelection()?.isCollapsed !== false) onTag?.();
  }
  return (
    <li
      data-mentioned={mentioned || undefined}
      data-tagged={tagged || undefined}
      // 鍵盤使用名稱的按鈕，點選由這裡一併處理。
      onClick={canTag ? tag : undefined}
      className={
        '-m-2 flex gap-3.25 rounded-lg p-2 ' +
        (mentioned ? 'bg-selected ' : tagged ? 'bg-secondary/60 ' : '') +
        (canTag ? 'cursor-pointer' : '')
      }
    >
      <Initial name={sender.name} size="chat" other={!own} />
      <div className="min-w-0 flex-1">
        <div className="flex gap-2 leading-5.5">
          {/* 放不下時，等級與職業換到下一行。 */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
            <div className="flex min-w-0 items-baseline gap-1.5">
              {canTag ? (
                <button
                  type="button"
                  aria-label={copy.tag(sender.name)}
                  className="truncate text-md font-bold text-title"
                >
                  <span>{sender.name}</span>
                </button>
              ) : (
                <span
                  className={'truncate text-md font-bold ' + (own ? 'text-accent' : 'text-title')}
                >
                  {sender.name}
                </span>
              )}
              {sender.player_code && (
                <span className="shrink-0 text-xs">#{sender.player_code}</span>
              )}
            </div>
            {role && (
              <span className="shrink-0 rounded-sm bg-secondary px-2 text-xs leading-5">
                {role}
              </span>
            )}
          </div>
          <div className="shrink-0 text-xs leading-[inherit] text-muted">{children}</div>
        </div>
        <p
          className={
            'mt-0.5 text-md leading-5.5 wrap-anywhere ' + (faded ? 'text-muted' : 'text-title')
          }
        >
          <Body text={body} name={mention?.name} />
        </p>
      </div>
    </li>
  );
}

/** 強調訊息裡的「@名稱」。對方改名後和送出時的文字不同，不強調。 */
function Body({ text, name }: { text: string; name: string | undefined }) {
  const at = name === undefined ? -1 : text.indexOf('@' + name);
  if (at < 0 || !name) return text;
  const end = at + 1 + name.length;
  return (
    <>
      {text.slice(0, at)}
      <strong className="font-bold text-accent">{text.slice(at, end)}</strong>
      {text.slice(end)}
    </>
  );
}

/** 停在最下方時跟著新訊息捲動。往上看舊訊息時保持位置，並提供回到最下方的按鈕。 */
function Scroller({
  label,
  latest,
  sent,
  children,
}: {
  label: string;
  /** 最新一則訊息，改變時代表有新訊息。 */
  latest: string | undefined;
  /** 自己最後送出、還沒有結果的訊息。送出時一律回到最下方。 */
  sent: string | undefined;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  /** 離開最下方時的最新一則。停在最下方時為 null。 */
  const [seen, setSeen] = useState<string | null | undefined>(null);

  function toBottom() {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }
  const follow = useEffectEvent(() => {
    if (seen === null) toBottom();
  });
  useLayoutEffect(() => {
    follow();
  }, [latest]);
  useLayoutEffect(() => {
    if (sent) toBottom();
  }, [sent]);
  useEffect(() => {
    // 手機切到聊天，或輸入框上方出現說明時，可見高度會改變。
    const observer = new ResizeObserver(() => {
      follow();
    });
    if (box.current) observer.observe(box.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    // 左右與上下各留 8px，標示訊息的底色才不會被裁切。
    <div className="relative -mx-2 mt-1.5 mb-1 min-h-0 flex-1">
      <div
        ref={box}
        role="log"
        aria-label={label}
        tabIndex={0}
        onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
          const atBottom = scrollHeight - scrollTop - clientHeight < NEAR_BOTTOM;
          setSeen((current) => (atBottom ? null : current === null ? latest : current));
        }}
        className="h-full overflow-y-auto overscroll-contain p-2"
      >
        {children}
      </div>
      {seen !== null && seen !== latest && (
        <button
          type="button"
          onClick={() => {
            toBottom();
            setSeen(null);
          }}
          className="absolute bottom-3 left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-4 text-md font-bold text-on-primary shadow-[0_4px_14px_rgb(0_0_0/45%)]"
        >
          <ArrowDown size={16} aria-hidden="true" />
          {copy.newer}
        </button>
      )}
    </div>
  );
}
