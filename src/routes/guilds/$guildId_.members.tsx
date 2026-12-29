import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import * as v from 'valibot';
import { guildCopy, GuildRoster } from '../../features/guild';
import { buttonVariants } from '../../shared/ui/button';

export const Route = createFileRoute('/guilds/$guildId_/members')({
  beforeLoad: ({ params }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router 以丟出 notFound() 顯示 404。
    if (!v.is(v.pipe(v.string(), v.uuid()), params.guildId)) throw notFound();
  },
  component: Members,
});

function Members() {
  const { guildId } = Route.useParams();
  const navigate = Route.useNavigate();
  const home = { to: '/guilds/$guildId', params: { guildId } } as const;
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <GuildRoster
        key={guildId}
        guildId={guildId}
        homeLink={
          <Link {...home} className={buttonVariants({ variant: 'secondary' })}>
            {guildCopy.home}
          </Link>
        }
        onGone={() => void navigate({ to: '/guilds', state: { guildGone: true }, replace: true })}
        onLost={() => void navigate({ ...home, replace: true })}
        onLeft={() => void navigate({ to: '/guilds', replace: true })}
      />
    </>
  );
}
