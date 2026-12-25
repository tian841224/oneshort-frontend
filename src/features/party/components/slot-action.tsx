import type { ComponentProps } from 'react';

const looks = {
  join: 'min-w-19 bg-selected text-accent',
  plain: 'min-w-14 bg-secondary text-title',
  primary: 'min-w-14 bg-primary text-on-primary',
  kick: 'min-w-14 bg-kick text-kick-text',
};

/**
 * 席位與申請右側的小按鈕。外觀高 32px，可點範圍仍有 44px。label 要能分辨是哪一列的按鈕。
 * relative 讓按鈕疊在整列的招募開關上方。
 */
export function SlotAction({
  label,
  look,
  children,
  ...props
}: { label: string; look: keyof typeof looks } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      className="group relative flex h-11 shrink-0 items-center"
      {...props}
    >
      <span
        className={
          'block rounded-md px-3 text-center text-sm leading-8 font-bold whitespace-nowrap group-hover:underline group-disabled:bg-secondary group-disabled:text-muted ' +
          looks[look]
        }
      >
        {children}
      </span>
    </button>
  );
}
