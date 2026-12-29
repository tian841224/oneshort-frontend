import { Crown, Settings, Users } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../shared/api';
import { guildText } from '../../../shared/text';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { Initial } from '../../../shared/ui/initial';
import { useMe } from '../../identity';
import type { GuildDetail } from '../api';
import { guildCopy as copy, joinLabel, roleLabel } from '../copy';
import { GuildEvents, useJoinResult } from '../events';
import { guildIcon } from '../icons';
import { useGuild, useGuildFormOwner } from '../queries';
import { headingStyle, sectionStyle, Unread } from './guild-card';
import { GuildForm } from './guild-form';
import { GuildJoin } from './guild-join';

export function GuildHome({
  guildId,
  onGone,
  membersLink,
}: {
  guildId: string;
  onGone: () => void;
  membersLink: ReactNode;
}) {
  const me = useMe();
  const online = useOnline();
  const account = !me.isSuccess
    ? undefined
    : me.data?.account.kind === 'MEMBER'
      ? me.data.account.id
      : null;
  const query = useGuild(guildId, account);
  useJoinResult(account);
  const guild = query.isFetchedAfterMount && query.isSuccess ? query.data : undefined;
  const owner = useGuildFormOwner(guild, account);
  const joining = guild && account !== undefined ? { guild, account } : owner;
  const [editing, setEditing] = useState<{ account: string; guild: GuildDetail }>();
  if (editing && me.isSuccess && editing.account !== account) setEditing(undefined);
  const gone = query.error instanceof ApiError && query.error.code === 'GUILD_NOT_FOUND';
  const leaving = useRef(false);
  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    onGone();
  }
  useEffect(() => {
    if (!gone || leaving.current) return;
    leaving.current = true;
    onGone();
  }, [gone, onGone]);
  if (gone) return null;
  const unread = !me.isSuccess ? me : !guild ? query : undefined;
  const canManage = account && guild?.my_role === 'LEADER';
  const disabled = !online || !canManage || query.fetchStatus !== 'idle';
  return (
    <div>
      {account && guild?.my_role && (
        <GuildEvents guildId={guildId} accountId={account} onDisbanded={leave} />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2 lg:mb-6">
        <h2 className={headingStyle + ' mr-auto'}>{copy.home}</h2>
        {joining && !joining.guild.my_role && (
          <GuildJoin
            guild={joining.guild}
            accountId={joining.account}
            suspended={!!unread}
            disabled={
              !!unread || !online || me.fetchStatus !== 'idle' || query.fetchStatus !== 'idle'
            }
          />
        )}
        {canManage && (
          <Button
            className="px-3"
            aria-haspopup="dialog"
            disabled={disabled}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setEditing({ account, guild });
            }}
          >
            <Settings aria-hidden="true" />
            {copy.settings}
          </Button>
        )}
      </div>
      {unread && !editing && <Unread query={unread} />}
      {guild && (
        <Profile
          guild={guild}
          account={account}
          membersLink={account && guild.my_role ? membersLink : null}
        />
      )}
      {editing && (
        <GuildForm
          guild={guild ?? editing.guild}
          accountId={editing.account}
          disabled={disabled}
          recovery={unread && <Unread query={unread} />}
          onClose={() => {
            setEditing(undefined);
          }}
          onDisbanded={leave}
        />
      )}
    </div>
  );
}

function Profile({
  guild,
  account,
  membersLink,
}: {
  guild: GuildDetail;
  account: string | null | undefined;
  membersLink: ReactNode;
}) {
  const description = guildText(guild.description_html);
  const officers = guild.officers
    .filter((member) => member.role === 'LEADER' || member.role === 'OFFICER')
    .sort((a, b) => Number(b.role === 'LEADER') - Number(a.role === 'LEADER'));
  return (
    <>
      <div className="flex items-center gap-3.5 rounded-xl bg-surface px-4 py-5 lg:gap-5 lg:px-6 lg:py-7">
        <img
          referrerPolicy="no-referrer"
          alt=""
          className="size-11.5 shrink-0 object-contain lg:size-19"
          src={guildIcon(guild.icon_version).src}
        />
        <div className="min-w-0">
          <h3 className="text-prominent font-bold text-title [overflow-wrap:anywhere] lg:text-xl">
            <bdi>{guild.name}</bdi>
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm lg:mt-2 lg:text-lg">
            <span className="flex items-center gap-1.5">
              <Users size={16} aria-hidden="true" />
              {copy.members(guild.member_count)}
            </span>
            <span className="border-l border-divider pl-3 text-accent">
              {joinLabel(guild.join_mode)}
            </span>
          </div>
        </div>
      </div>
      <section className="mt-6 lg:mt-8">
        <h3 className={sectionStyle}>{copy.description}</h3>
        <p className="mt-3 rounded-lg bg-surface px-4 py-4 text-md leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] lg:px-5 lg:text-lg lg:leading-7">
          {description || copy.noDescription}
        </p>
      </section>
      <section className="mt-6 lg:mt-8">
        <div className="flex items-center justify-between gap-2">
          <h3 className={sectionStyle}>{copy.officers}</h3>
          {membersLink}
        </div>
        <ul className="mt-3 grid gap-2.5 lg:gap-3" aria-label={copy.officers}>
          {officers.map(({ account_id, display_name, player_code, role }) => {
            const self = account === account_id;
            const name = display_name ?? copy.unknownName;
            const leader = role === 'LEADER';
            return (
              <li
                key={account_id}
                className={
                  'flex items-center gap-3 rounded-lg border-l-4 py-3 pr-4 pl-2.5 lg:gap-4 lg:py-4 lg:pr-5 lg:pl-4 ' +
                  (self ? 'border-accent bg-selected' : 'border-transparent bg-surface')
                }
              >
                <Initial name={name} size="list" other={!self} />
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                  <bdi className="text-lg font-bold text-title [overflow-wrap:anywhere] lg:text-base">
                    {name}
                  </bdi>
                  {player_code && <bdi className="text-sm lg:text-md">#{player_code}</bdi>}
                </span>
                <span
                  className={
                    'flex shrink-0 items-center gap-1.5 text-md font-bold lg:text-lg ' +
                    (leader ? 'text-accent' : 'text-body')
                  }
                >
                  {leader && <Crown size={18} aria-hidden="true" />}
                  {roleLabel(role)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
