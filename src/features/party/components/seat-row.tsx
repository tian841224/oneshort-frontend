import type { ComponentProps, ReactNode } from 'react';
import { useJobClasses } from '../../catalog';
import { vacancyCopy } from '../copy';
import { editCopy } from '../page-copy';
import type { Condition } from '../draft';
import { jobText, levelText } from '../vacancy';

/** 設定空位時的一列。 */
export function SeatRow({ order, children }: { order: number; children: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center gap-1.5 rounded-row bg-nav pr-1 pl-2.5 min-[360px]:gap-2.25">
      <span className="w-4.25 shrink-0 text-sm font-bold text-muted">
        {String(order).padStart(2, '0')}
      </span>
      {children}
    </li>
  );
}

/** 空位的職業與等級。shut 是已關閉招募的空位。 */
export function VacancyInfo({ shut = false, ...condition }: Condition & { shut?: boolean }) {
  const { data: jobs } = useJobClasses();
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm leading-4.75 font-bold text-accent">
        {jobText(condition.job_class_ids, jobs)}
      </span>
      <span className="block text-xs leading-4.25">
        {levelText(condition) || vacancyCopy.anyLevel}
        {shut && <span className="text-muted"> · {editCopy.shut}</span>}
      </span>
    </span>
  );
}

/** 外觀高 34px，可點範圍仍有 44px。 */
export function SeatAction({
  label,
  look,
  children,
  ...props
}: { label: string; look: string } & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} className="flex h-11 shrink-0 items-center" {...props}>
      <span
        className={'rounded-lg px-2.25 text-sm leading-8.5 font-bold whitespace-nowrap ' + look}
      >
        {children}
      </span>
    </button>
  );
}
