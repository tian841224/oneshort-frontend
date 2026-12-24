import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export const headingStyle =
  'text-xl font-bold text-title lg:text-[26px] lg:leading-9 lg:font-normal';

/** 取代整個內容區的說明，附上接下來可以做的操作。 */
export function Notice({
  title,
  subtitle,
  icon: Icon,
  text,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  text: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <h2 className={headingStyle}>{title}</h2>
      {subtitle && (
        <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere] lg:text-lg">{subtitle}</p>
      )}
      <div className="mt-15 flex min-h-104 flex-col items-center gap-8 rounded-lg bg-surface px-3.5 pt-12 pb-10.5 text-center lg:mt-21">
        <span className="grid size-17.5 place-items-center rounded-xl bg-selected text-accent">
          <Icon size={36} aria-hidden="true" />
        </span>
        <div className="font-bold text-title lg:text-xl lg:font-normal">{text}</div>
        <div className="mt-auto grid w-full max-w-154 grid-cols-2 gap-3 *:only:col-span-2">
          {children}
        </div>
      </div>
    </>
  );
}
