import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { dayParts, weekOf } from '../time/week';

const arrow = 'grid size-11 place-items-center rounded-action text-title';

/** 換週後按下的按鈕可能不再顯示，這時把焦點移到另一個方向的按鈕，避免鍵盤操作中斷。 */
function turnWeek({ currentTarget }: MouseEvent<HTMLButtonElement>, turn: () => void) {
  const arrows = currentTarget.parentElement;
  flushSync(turn);
  if (!currentTarget.isConnected) arrows?.querySelector('button')?.focus({ preventScroll: true });
}

/** 跨月或跨年時列出兩個月份，例如 2026 年 12 月–2027 年 1 月。 */
function monthTitle(days: string[]) {
  const [first = '', last = first] = [days[0], days.at(-1)];
  const from = dayParts(first);
  const to = dayParts(last);
  const title = `${String(from.year)} 年 ${String(from.month)} 月`;
  if (from.month === to.month) return title;
  return `${title}–${from.year === to.year ? '' : `${String(to.year)} 年 `}${String(to.month)} 月`;
}

/**
 * 一週的日期列，標出今天與有內容的日子。日期都是臺灣的 YYYY-MM-DD。
 * 今天以前的日子沒有內容可看，不能選。沒有 onPrevious 或 onNext 時不顯示該方向的按鈕。
 * 兩者都要同步更新顯示的那一週，換週後才能移動焦點。
 */
export function WeekCalendar({
  day,
  label,
  today,
  marked,
  selected,
  onSelect,
  onPrevious,
  onNext,
}: {
  /** 要顯示的那一週的任何一天。 */
  day: string;
  label: string;
  today: string;
  marked: ReadonlySet<string>;
  selected: string | undefined;
  onSelect: (day: string) => void;
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
}) {
  const days = weekOf(day);
  return (
    <div className="rounded-xl bg-surface px-2 pt-1 pb-3 lg:px-5 lg:pb-4">
      <div className="flex min-h-11 items-center justify-between gap-2 pl-2 text-title">
        <p className="text-md font-bold lg:text-lg">{monthTitle(days)}</p>
        <div className="flex items-center text-md font-bold">
          {onPrevious && (
            <button
              type="button"
              aria-label="上一週"
              className={arrow}
              onClick={(event) => {
                turnWeek(event, onPrevious);
              }}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          )}
          <span className={onNext ? '' : 'pr-3'}>{label}</span>
          {onNext && (
            <button
              type="button"
              aria-label="下一週"
              className={arrow}
              onClick={(event) => {
                turnWeek(event, onNext);
              }}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div role="group" aria-label={label} className="grid grid-cols-7">
        {days.map((item) => {
          const { month, date, weekday } = dayParts(item);
          const busy = marked.has(item);
          const pressed = item === selected;
          const highlighted = pressed || item === today;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={pressed}
              aria-current={item === today ? 'date' : undefined}
              disabled={item < today}
              className="relative min-w-0 disabled:opacity-45"
              onClick={() => {
                onSelect(item);
              }}
            >
              <span
                className={
                  'mx-auto flex h-17 w-9.5 flex-col items-center justify-center gap-1 rounded-row lg:h-21.5 lg:w-15 lg:gap-1.5 ' +
                  (pressed
                    ? 'bg-primary text-on-primary'
                    : highlighted
                      ? 'bg-selected text-accent'
                      : '')
                }
              >
                <span className="text-xs lg:text-sm">
                  <span className="sr-only">星期</span>
                  {weekday}
                </span>
                <span
                  className={
                    'text-base font-bold lg:text-prominent ' + (highlighted ? '' : 'text-title')
                  }
                >
                  <span className="sr-only">{month} 月 </span>
                  {date}
                  <span className="sr-only"> 日</span>
                </span>
                <span
                  className={
                    'size-1.25 rounded-full ' +
                    (busy ? (pressed ? 'bg-on-primary' : 'bg-accent') : '')
                  }
                >
                  {busy && <span className="sr-only">有預約</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
