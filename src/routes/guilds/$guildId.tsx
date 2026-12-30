import { createFileRoute, notFound } from '@tanstack/react-router';
import * as v from 'valibot';
import { GuildPageContent } from './-guild-page';

export const Route = createFileRoute('/guilds/$guildId')({
  validateSearch: ({ view }): { view?: 'intro' | 'settings' | undefined } => ({
    view: v.is(v.picklist(['intro', 'settings']), view) ? view : undefined,
  }),
  beforeLoad: ({ params }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router 以丟出 notFound() 顯示 404。
    if (!v.is(v.pipe(v.string(), v.uuid()), params.guildId)) throw notFound();
  },
  component: Home,
});

function Home() {
  const { guildId } = Route.useParams();
  const { view } = Route.useSearch();
  return <GuildPageContent guildId={guildId} page={view ?? 'home'} />;
}
