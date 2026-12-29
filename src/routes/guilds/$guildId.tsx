import { createFileRoute, notFound } from '@tanstack/react-router';
import * as v from 'valibot';
import { GuildHome } from '../../features/guild';

export const Route = createFileRoute('/guilds/$guildId')({
  beforeLoad: ({ params }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router 以丟出 notFound() 顯示 404。
    if (!v.is(v.pipe(v.string(), v.uuid()), params.guildId)) throw notFound();
  },
  component: Home,
});

function Home() {
  const { guildId } = Route.useParams();
  const navigate = Route.useNavigate();
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <GuildHome
        key={guildId}
        guildId={guildId}
        onGone={() => void navigate({ to: '/guilds', state: { guildGone: true }, replace: true })}
      />
    </>
  );
}
