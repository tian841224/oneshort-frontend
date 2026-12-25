import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { control } from '../../../shared/ui/field';

export const selectStyle = control + ' appearance-none pr-9 disabled:text-muted';

/** 替套用 selectStyle 的選單加上箭頭。 */
export function Select({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
        aria-hidden="true"
        size={16}
      />
    </div>
  );
}
