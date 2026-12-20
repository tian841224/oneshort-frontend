import { createFileRoute } from '@tanstack/react-router';
import { Users } from 'lucide-react';

export const Route = createFileRoute('/')({
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <h2 className="text-xl font-bold text-title">所有房間</h2>
      <div className="mt-4 flex flex-col items-center gap-4 rounded-xl bg-surface px-4 py-16 text-muted">
        <Users size={36} aria-hidden="true" />
        <p>目前沒有房間</p>
      </div>
    </>
  );
}
