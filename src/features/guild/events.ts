import { useQueryClient } from '@tanstack/react-query';
import { restartQueries } from '../../shared/api';
import { isRevoked, refetchType, useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { guildKeys } from './queries';

/** 只有成員掛載。訂閱成功後補讀一次，涵蓋開啟首頁到訂閱完成之間的變動。 */
export function GuildEvents({
  guildId,
  onDisbanded,
}: {
  guildId: string;
  onDisbanded: () => void;
}) {
  const client = useQueryClient();
  const room = 'guild:' + guildId;
  function refresh() {
    for (const queryKey of [guildKeys.detail(guildId), guildKeys.mine()])
      void restartQueries(client, { queryKey, refetchType: refetchType() });
  }
  function changed({ data }: { data: { guild_id: string } }) {
    if (data.guild_id === guildId) refresh();
  }
  useRealtimeRoom(room, refresh);
  useRealtimeEvent('guild.updated', changed);
  useRealtimeEvent('guild.member_joined', changed);
  useRealtimeEvent('guild.member_left', changed);
  useRealtimeEvent('guild.member_role_changed', changed);
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    if (isRevoked(data, room) || isRevoked(data, room + ':officers')) refresh();
  });
  useRealtimeEvent('guild.disbanded', ({ data }) => {
    if (data.guild_id !== guildId) return;
    void client.invalidateQueries({ queryKey: guildKeys.mine() });
    void client.invalidateQueries({ queryKey: guildKeys.detail(guildId), refetchType: 'none' });
    onDisbanded();
  });
  return null;
}
