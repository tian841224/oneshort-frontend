import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { memberAccount, useMe } from '../../identity';
import { guildCopy as copy } from '../copy';
import { GuildEvents, useJoinResult } from '../events';
import { formCopy } from '../form-copy';
import { useGuild, useGuildFormOwner } from '../queries';
import { GuildAnnouncements } from './guild-announcements';
import { GuildCalendar } from './guild-calendar';
import { Unread } from './guild-card';
import { GuildForm } from './guild-form';
import { GuildJoin } from './guild-join';
import { GuildParties } from './guild-parties';
import { GuildIntro, GuildProfile, type GuildPage, type GuildPageProps } from './guild-profile';

/** 只有成員看得到的分頁。 */
const restricted: GuildPage[] = ['announcements', 'parties', 'calendar'];

export function GuildHome({
  guildId,
  page,
  links,
  onGone,
  onReturn,
}: GuildPageProps & { page: Exclude<GuildPage, 'members'> }) {
  const me = useMe();
  const online = useOnline();
  const account = memberAccount(me);
  const query = useGuild(guildId, account);
  useJoinResult(account);
  const guild = query.isFetchedAfterMount && query.isSuccess ? query.data : undefined;
  const owner = useGuildFormOwner(guildId, guild, account, query);
  const joining = guild && account !== undefined ? { guild, account } : owner;
  const editing = page === 'settings' && owner?.guild.my_role === 'LEADER' ? owner : undefined;
  // 收回管理權後卸載舊表單，只有原會籍仍在時才保留重試入口。
  const membership =
    account && query.joinedAt && JSON.stringify([account, guildId, query.joinedAt]);
  const [editor, setEditor] = useState<string>();
  if (editing && membership && editor !== membership) setEditor(membership);
  else if (editor && (page !== 'settings' || (membership !== undefined && editor !== membership)))
    setEditor(undefined);
  // 撤銷可能先卸載設定表單。只有仍在這個公會的原帳號能處理解散回應。
  const [disbandedBy, setDisbandedBy] = useState<string>();
  if (disbandedBy && account !== undefined && account !== disbandedBy) setDisbandedBy(undefined);
  const gone =
    (!!account && account === disbandedBy && me.fetchStatus === 'idle') ||
    (query.error instanceof ApiError && query.error.code === 'GUILD_NOT_FOUND');
  const denied =
    account !== undefined &&
    ((restricted.includes(page) && (!account || guild?.my_role === null)) ||
      (page === 'settings' && (!account || (!!guild && guild.my_role !== 'LEADER'))));
  const leaving = useRef(false);
  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    onGone();
  }
  useEffect(() => {
    if (leaving.current) return;
    if (gone) {
      leaving.current = true;
      onGone();
    } else if (denied) onReturn();
  }, [gone, denied, onGone, onReturn]);
  if (gone || denied) return null;
  const unread = account === undefined ? me : !guild ? query : undefined;
  if (!editing && unread?.isError && editor && editor === membership)
    return (
      <ResponsiveDialog open mode="compact" title={formCopy.settings} onClose={onReturn}>
        <Unread query={unread} />
      </ResponsiveDialog>
    );
  const busy = query.fetchStatus !== 'idle' || (!!guild?.my_role && query.confirming);
  const board = page === 'home' || page === 'announcements';
  return (
    <div>
      {page === 'home' && <h2 className="sr-only">{copy.home}</h2>}
      {account && guild?.my_role && (
        <GuildEvents guildId={guildId} accountId={account} onDisbanded={leave} />
      )}
      {unread && !editing && <Unread query={unread} />}
      {guild && <GuildProfile guild={guild} links={links} />}
      {joining && !joining.guild.my_role && !editing && (
        <div className="mt-3">
          <GuildJoin
            guild={joining.guild}
            accountId={joining.account}
            suspended={!!unread}
            disabled={!!unread || !online || me.fetchStatus !== 'idle' || busy}
          />
        </div>
      )}
      {guild && !editing && (!guild.my_role || page === 'intro') && (
        <GuildIntro guild={guild} account={account} />
      )}
      {board && owner?.guild.my_role && (
        <GuildAnnouncements
          key={owner.key}
          guild={owner.guild}
          account={owner.account}
          suspended={!!unread}
          blocked={busy}
        />
      )}
      {page === 'parties' && owner?.guild.my_role && owner.joinedAt && (
        <GuildParties
          key={owner.key}
          guild={owner.guild}
          account={owner.account}
          joinedAt={owner.joinedAt}
          suspended={!!unread}
          blocked={busy}
        />
      )}
      {page === 'calendar' && owner?.guild.my_role && owner.joinedAt && (
        <GuildCalendar
          key={owner.key}
          guildId={guildId}
          account={unread ? null : owner.account}
          joinedAt={owner.joinedAt}
          blocked={busy}
        />
      )}
      {editing && (
        <GuildForm
          key={editing.key}
          inline
          guild={editing.guild}
          accountId={editing.account}
          disabled={!online || !account || guild?.my_role !== 'LEADER' || busy}
          recovery={unread && <Unread query={unread} />}
          onClose={onReturn}
          onDisbanded={() => {
            setDisbandedBy(editing.account);
          }}
        />
      )}
    </div>
  );
}
