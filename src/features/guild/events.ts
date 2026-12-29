import { useQueryClient } from '@tanstack/react-query';
import { restartQueries } from '../../shared/api';
import { isRevoked, refetchType, useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { guildKeys, recheckGuildAccess } from './queries';

export function useJoinResult(accountId: string | null | undefined) {
  const client = useQueryClient();
  useRealtimeEvent('guild.join_request.reviewed', ({ room, data }) => {
    if (!accountId || room !== 'account:' + accountId) return;
    for (const queryKey of [guildKeys.detail(data.guild_id), guildKeys.mine(), guildKeys.lists()])
      void restartQueries(client, { queryKey, refetchType: refetchType() });
  });
}

export function OfficerEvents({ guildId }: { guildId: string }) {
  const client = useQueryClient();
  function refresh() {
    void restartQueries(client, {
      queryKey: guildKeys.requests(guildId),
      refetchType: refetchType(),
    });
  }
  useRealtimeRoom('guild:' + guildId + ':officers', refresh);
  useRealtimeEvent('guild.join_request.created', ({ data }) => {
    if (data.guild_id === guildId) refresh();
  });
  return null;
}

/** 只有成員掛載。訂閱成功後補讀一次，涵蓋開啟首頁到訂閱完成之間的變動。 */
export function GuildEvents({
  guildId,
  accountId,
  onDisbanded,
}: {
  guildId: string;
  accountId: string;
  onDisbanded: () => void;
}) {
  const client = useQueryClient();
  const room = 'guild:' + guildId;
  function refresh() {
    for (const queryKey of [
      guildKeys.detail(guildId),
      guildKeys.mine(),
      guildKeys.members(guildId),
      guildKeys.requests(guildId),
    ])
      void restartQueries(client, { queryKey, refetchType: refetchType() });
  }
  function revoke() {
    recheckGuildAccess(client, guildId);
    void restartQueries(client, { queryKey: guildKeys.mine(), refetchType: refetchType() });
  }
  function checkRole({ data }: { data: { guild_id: string; account_id: string } }) {
    if (data.guild_id !== guildId) return;
    if (data.account_id === accountId) revoke();
    else refresh();
  }
  function changed({ data }: { data: { guild_id: string } }) {
    if (data.guild_id === guildId) refresh();
  }
  useRealtimeRoom(room, refresh);
  useRealtimeEvent('guild.updated', changed);
  useRealtimeEvent('guild.member_joined', changed);
  useRealtimeEvent('guild.member_left', checkRole);
  useRealtimeEvent('guild.member_role_changed', checkRole);
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    if (isRevoked(data, room) || isRevoked(data, room + ':officers')) revoke();
  });
  useRealtimeEvent('guild.disbanded', ({ data }) => {
    if (data.guild_id !== guildId) return;
    void client.invalidateQueries({ queryKey: guildKeys.mine() });
    void client.invalidateQueries({ queryKey: guildKeys.detail(guildId), refetchType: 'none' });
    onDisbanded();
  });
  return null;
}
