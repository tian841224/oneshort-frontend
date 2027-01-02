import { GuildRooms } from '../../party';
import type { GuildDetail } from '../api';
import { guildCopy as copy } from '../copy';
import { useCreateGuildParty, useGuildParties } from '../queries';
import { MemberList } from './member-list';

export function GuildParties({
  guild: { id, name },
  account,
  joinedAt,
  suspended,
  blocked,
}: {
  guild: GuildDetail;
  account: string;
  joinedAt: string;
  suspended: boolean;
  blocked: boolean;
}) {
  const query = useGuildParties(id, suspended ? null : account, joinedAt);
  const create = useCreateGuildParty(id, account);
  return (
    <GuildRooms guild={{ id, name, create }} suspended={suspended} disabled={suspended || blocked}>
      {(action, card) => (
        <MemberList title={copy.parties} empty={copy.noParties} action={action} query={query}>
          {(room) => <div className="h-22 lg:h-27">{card(room)}</div>}
        </MemberList>
      )}
    </GuildRooms>
  );
}
