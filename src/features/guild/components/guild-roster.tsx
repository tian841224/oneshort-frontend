import { useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api';
import { memberAccount, useMe } from '../../identity';
import { guildCopy as copy } from '../copy';
import { GuildEvents, OfficerEvents } from '../events';
import { formCopy } from '../form-copy';
import { useGuild, useGuildFormOwner } from '../queries';
import { canReview } from '../rules';
import { Unread } from './guild-card';
import { GuildMembers } from './guild-members';
import { GuildProfile, type GuildPageProps } from './guild-profile';

export function GuildRoster({
  guildId,
  links,
  onReturn,
  onLeft,
  onGone,
}: GuildPageProps & { onLeft: () => void }) {
  const me = useMe();
  const member = memberAccount(me);
  const account = member ?? undefined;
  const query = useGuild(guildId, account);
  const guild = query.isFetchedAfterMount && query.isSuccess ? query.data : undefined;
  const owner = useGuildFormOwner(guildId, guild, member, query);
  const [disbanded, setDisbanded] = useState<string>();
  const gone =
    (!!account && disbanded === account) ||
    (query.error instanceof ApiError && query.error.code === 'GUILD_NOT_FOUND');
  const lost = member !== undefined && (!account || guild?.my_role === null);
  // 推播可能先於離會回應。先卸載名單和訂閱，只有原頁面上的同一次離會可以決定導向。
  const attempt = { account, guildId, joinedAt: query.joinedAt, success: false, checking: false };
  const [leave, setLeave] = useState<typeof attempt>();
  const current =
    leave?.guildId === guildId &&
    leave.account === account &&
    !!leave.joinedAt &&
    (!query.joinedAt || leave.joinedAt === query.joinedAt);
  if (leave && member !== undefined && !current) setLeave(undefined);
  // 撤銷先到時，不能把暫缺的入會時間當成原會籍。等詳情確認已離會或清單確認新的入會時間。
  const waiting =
    leave?.checking && !gone && (query.confirming || (!lost && (!query.joinedAt || !guild)));
  useEffect(() => {
    if (leave) {
      if (leave.success && current && !waiting && me.fetchStatus === 'idle') onLeft();
    } else if (gone) onGone();
    else if (lost) onReturn();
  }, [leave, current, waiting, me.fetchStatus, gone, lost, onLeft, onReturn, onGone]);
  if (leave?.success && (!account || me.fetchStatus !== 'idle')) return <Unread query={me} />;
  if (waiting) return <Unread query={query.confirming ? query.memberships : query} />;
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
          {canReview(guild.my_role) && <OfficerEvents guildId={guildId} accountId={account} />}
          <h2 className="sr-only">{copy.roster}</h2>
          <GuildProfile guild={guild} links={links} />
        </>
      )}
      {owner?.guild.my_role && (
        <GuildMembers
          key={owner.key}
          suspended={!!unread}
          disabled={!!unread || query.confirming || !query.joinedAt || query.fetchStatus !== 'idle'}
          guild={owner.guild}
          accountId={owner.account}
          onLeaving={(pending) => {
            if (pending) setLeave(attempt);
            else setLeave((current) => (current === attempt ? undefined : current));
          }}
          onLeft={(checking) => {
            setLeave((current) =>
              current === attempt ? { ...attempt, success: true, checking } : current,
            );
          }}
        />
      )}
    </div>
  );
}
