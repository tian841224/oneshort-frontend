import { Link, useNavigate } from '@tanstack/react-router';
import { guildCopy as copy, GuildHome, GuildRoster, type GuildPage } from '../../features/guild';

const tab =
  'relative flex min-h-11 items-center justify-center text-md font-bold text-muted hover:text-title aria-[current=page]:text-accent aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-0.75 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-primary lg:min-w-22 lg:text-lg';

export function GuildPageContent({ guildId, page }: { guildId: string; page: GuildPage }) {
  const navigate = useNavigate();
  const params = { guildId };
  const home = { to: '/guilds/$guildId', params } as const;
  const links = {
    intro: (
      <Link className={tab} {...home} search={{ view: 'intro' }} aria-label={copy.description}>
        {copy.tabs.intro}
      </Link>
    ),
    announcements: (
      <Link
        className={tab}
        to="/guilds/$guildId/announcements"
        params={params}
        aria-current={page === 'home' ? 'page' : undefined}
        aria-label={copy.announcements}
      >
        {copy.tabs.announcements}
      </Link>
    ),
    parties: (
      <Link className={tab} {...home} search={{ view: 'parties' }} aria-label={copy.parties}>
        {copy.tabs.parties}
      </Link>
    ),
    calendar: (
      <Link className={tab} {...home} search={{ view: 'calendar' }} aria-label={copy.calendar}>
        {copy.tabs.calendar}
      </Link>
    ),
    members: (
      <Link className={tab} to="/guilds/$guildId/members" params={params} aria-label={copy.roster}>
        {copy.tabs.members}
      </Link>
    ),
    settings: (
      <Link className={tab} {...home} search={{ view: 'settings' }} aria-label={copy.settings}>
        {copy.tabs.settings}
      </Link>
    ),
  };
  const shared = {
    guildId,
    links,
    onGone: () => void navigate({ to: '/guilds', state: { guildGone: true }, replace: true }),
    onReturn: () => void navigate({ ...home, replace: true }),
  };
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      {page === 'members' ? (
        <GuildRoster
          key={guildId}
          {...shared}
          onLeft={() => void navigate({ to: '/guilds', replace: true })}
        />
      ) : (
        <GuildHome key={guildId} {...shared} page={page} />
      )}
    </>
  );
}
