import { chatCopy } from '../copy';

export function MessagesSkeleton() {
  return (
    <div aria-busy="true" className="mt-4 grid animate-pulse gap-4.5">
      <p className="sr-only">{chatCopy.loading}</p>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex gap-3.25">
          <div className="size-8.5 rounded-full bg-secondary" />
          <div className="h-11 flex-1 rounded-row bg-secondary" />
        </div>
      ))}
    </div>
  );
}
