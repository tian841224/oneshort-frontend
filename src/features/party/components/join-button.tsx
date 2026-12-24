import type { ComponentProps } from 'react';
import { roomCopy as copy } from '../copy';

/** 席位右側的小按鈕。外觀高 32px，可點範圍仍有 44px。 */
export const slotAction =
  'block min-w-19 rounded-md px-3 text-center text-sm leading-8 font-bold whitespace-nowrap';

export function JoinButton({
  applying,
  slotOrder,
  ...props
}: { applying: boolean; slotOrder: number } & ComponentProps<'button'>) {
  const label = applying ? copy.apply : copy.join;
  return (
    <button
      type="button"
      aria-label={copy.atSlot(label, slotOrder)}
      className="group flex h-11 shrink-0 items-center"
      {...props}
    >
      <span
        className={
          slotAction +
          ' bg-selected text-accent group-hover:underline group-disabled:bg-secondary group-disabled:text-muted'
        }
      >
        {label}
      </span>
    </button>
  );
}
