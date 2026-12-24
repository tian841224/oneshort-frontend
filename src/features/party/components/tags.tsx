import { joinCopy } from '../copy';
import type { joinMethod } from '../room';

const methodColors = {
  open: 'bg-live text-recruiting',
  password: 'bg-selected text-accent',
  approval: 'bg-selected text-accent',
  full: 'bg-secondary text-body',
};
export const tagStyle = 'shrink-0 rounded-sm px-2 py-0.75 text-xs font-bold';

export function MethodTag({ method }: { method: ReturnType<typeof joinMethod> }) {
  return <span className={`${tagStyle} ${methodColors[method]}`}>{joinCopy[method]}</span>;
}
