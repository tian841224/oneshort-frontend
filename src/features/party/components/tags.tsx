import { joinCopy } from '../copy';
import type { JoinMethod } from '../room';

const methodColors: Record<JoinMethod, string> = {
  open: 'bg-live text-recruiting',
  password: 'bg-selected text-accent',
  approval: 'bg-selected text-accent',
  full: 'bg-secondary text-body',
  hidden: 'bg-secondary text-title',
};
export const tagStyle = 'shrink-0 rounded-sm px-2 py-0.75 text-xs font-bold';

export function MethodTag({ method }: { method: JoinMethod }) {
  return <span className={`${tagStyle} ${methodColors[method]}`}>{joinCopy[method]}</span>;
}
