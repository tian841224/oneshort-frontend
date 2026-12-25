import type { ComponentProps } from 'react';
import { roomCopy as copy } from '../copy';
import { SlotAction } from './slot-action';

export function JoinButton({
  applying,
  slotOrder,
  ...props
}: { applying: boolean; slotOrder: number } & ComponentProps<'button'>) {
  const label = applying ? copy.apply : copy.join;
  return (
    <SlotAction label={copy.atSlot(label, slotOrder)} look="join" {...props}>
      {label}
    </SlotAction>
  );
}
