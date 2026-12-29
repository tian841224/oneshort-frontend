import { type ReactNode, useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api';
import { useMe } from '../../identity';
import { guildCopy as copy } from '../copy';
import { GuildEvents, OfficerEvents } from '../events';
import { formCopy } from '../form-copy';
import { useGuild, useGuildFormOwner } from '../queries';
import { canReview } from '../rules';
import { headingStyle, Unread } from './guild-card';
import { GuildMembers } from './guild-members';

interface Props {
  guildId: string;
  homeLink: ReactNode;
  onLost: () => void;
  onLeft: () => void;
  onGone: () => void;
}

export function GuildRoster({ guildId, homeLink, onLost, onLeft, onGone }: Props) {
  const me = useMe();
  const account =
    me.isSuccess && me.data?.account.kind === 'MEMBER' ? me.data.account.id : undefined;
  const query = useGuild(guildId, account);
  const guild = query.isFetchedAfterMount && query.isSuccess ? query.data : undefined;
  const owner = useGuildFormOwner(guild, me.isSuccess ? (account ?? null) : undefined);
  const [disbanded, setDisbanded] = useState<string>();
  const gone =
    (!!account && disbanded === account) ||
    (query.error instanceof ApiError && query.error.code === 'GUILD_NOT_FOUND');
  const lost = me.isSuccess && (!account || guild?.my_role === null);
  // 推播可能先於離會回應。先卸載名單和訂閱，只有原頁面上的同一次離會可以決定導向。
  const attempt = { account, guildId, success: false };
  const [leave, setLeave] = useState<typeof attempt>();
  const current = leave?.guildId === guildId && leave.account === account;
  if (leave && me.isSuccess && !current) setLeave(undefined);
  useEffect(() => {
    if (leave) {
      if (leave.success && current && me.fetchStatus === 'idle') onLeft();
    } else if (gone) onGone();
    else if (lost) onLost();
  }, [leave, current, me.fetchStatus, gone, lost, onLeft, onLost, onGone]);
  if (leave?.success && (!account || me.fetchStatus !== 'idle')) return <Unread query={me} />;
  if (lost || gone || leave?.success) return leave ? <p role="status">{formCopy.sending}</p> : null;
  const unread = !account ? me : !guild?.my_role ? query : undefined;
  return (
    <div>
      {unread && <Unread query={unread} />}
      {account && guild?.my_role && (
        <>
          <GuildEvents
            guildId={guildId}
            accountId={account}
            onDisbanded={() => {
              setDisbanded(account);
            }}
          />
          {canReview(guild.my_role) && <OfficerEvents guildId={guildId} />}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 lg:mb-6">
            <div className="min-w-0 flex-1">
              <h2 className={headingStyle}>{copy.roster}</h2>
              <bdi className="block truncate text-md text-muted">{guild.name}</bdi>
            </div>
            {homeLink}
          </div>
        </>
      )}
      {owner?.guild.my_role && (
        <GuildMembers
          key={owner.guild.id + owner.account + owner.guild.my_role}
          suspended={!!unread}
          disabled={!!unread || query.fetchStatus !== 'idle'}
          guild={owner.guild}
          accountId={owner.account}
          onLeaving={(pending) => {
            if (pending) setLeave(attempt);
            else setLeave((current) => (current === attempt ? undefined : current));
          }}
          onLeft={() => {
            setLeave((current) => (current === attempt ? { ...attempt, success: true } : current));
          }}
        />
      )}
    </div>
  );
}
