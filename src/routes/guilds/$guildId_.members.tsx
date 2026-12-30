import { createFileRoute, notFound } from '@tanstack/react-router';
import * as v from 'valibot';
import { GuildPageContent } from './-guild-page';

export const Route = createFileRoute('/guilds/$guildId_/members')({
  beforeLoad: ({ params }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router 以丟出 notFound() 顯示 404。
    if (!v.is(v.pipe(v.string(), v.uuid()), params.guildId)) throw notFound();
  },
  component: Members,
});

function Members() {
  const { guildId } = Route.useParams();
  return <GuildPageContent guildId={guildId} page="members" />;
}
