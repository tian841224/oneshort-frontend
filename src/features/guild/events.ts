import { useQueryClient } from '@tanstack/react-query';
import { type ErrorCode, restartQueries } from '../../shared/api';
import { refetchType, useRealtimeEvent, useRealtimeRoom } from '../../shared/realtime';
import { revokeGuildParties } from '../party';
import { demote, guildKeys, memberRoleQueries, recheckGuildAccess } from './queries';

const accessErrors = new Set<ErrorCode>([
  'ACCESS_FORBIDDEN',
  'ACCESS_MEMBER_REQUIRED',
  'ACCESS_SESSION_REQUIRED',
  'GUILD_FORBIDDEN',
  'GUILD_NOT_FOUND',
  'GUILD_MEMBER_NOT_FOUND',
  'IDENTITY_ACCOUNT_BANNED',
]);

export function useJoinResult(accountId: string | null | undefined) {
  const client = useQueryClient();
  useRealtimeEvent('guild.join_request.reviewed', ({ room, data }) => {
    if (!accountId || room !== 'account:' + accountId) return;
    for (const queryKey of [guildKeys.detail(data.guild_id), guildKeys.lists()])
      void restartQueries(client, { queryKey, refetchType: refetchType() });
  });
}

export function OfficerEvents({ guildId, accountId }: { guildId: string; accountId: string }) {
  const client = useQueryClient();
  function refresh() {
    void restartQueries(client, {
      queryKey: guildKeys.requests(guildId),
      refetchType: refetchType(),
    });
  }
  useRealtimeRoom('guild:' + guildId + ':officers', refresh, (code) => {
    if (accessErrors.has(code)) {
      demote(client, accountId, guildId);
      void recheckGuildAccess(client, guildId, accountId);
    }
  });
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
  function refresh(includeMemberships = true) {
    for (const queryKey of [
      guildKeys.detail(guildId),
      guildKeys.members(guildId),
      guildKeys.requests(guildId),
      guildKeys.announcements(guildId),
    ])
      void restartQueries(client, { queryKey, refetchType: refetchType() });
    if (includeMemberships)
      void restartQueries(client, { queryKey: guildKeys.mine(), refetchType: refetchType() });
  }
  function revoke() {
    revokeGuildParties(client, accountId, (id) => id === guildId);
    void recheckGuildAccess(client, guildId, accountId);
    void restartQueries(client, { queryKey: guildKeys.mine(), refetchType: refetchType() });
  }
  function changed({ data }: { data: { guild_id: string } }) {
    if (data.guild_id === guildId) refresh();
  }
  function announcementChanged({ data }: { data: { guild_id: string } }) {
    if (data.guild_id === guildId)
      void restartQueries(client, {
        queryKey: guildKeys.announcements(guildId),
        refetchType: refetchType(),
      });
  }
  useRealtimeRoom(room, refresh, (code) => {
    if (accessErrors.has(code)) revoke();
  });
  useRealtimeEvent('guild.updated', ({ data }) => {
    if (data.guild_id === guildId) refresh(false);
  });
  useRealtimeEvent('guild.member_joined', changed);
  useRealtimeEvent('guild.member_left', (event) => {
    if (event.data.account_id !== accountId) changed(event);
  });
  useRealtimeEvent('guild.member_role_changed', ({ data }) => {
    if (data.account_id === accountId || data.guild_id !== guildId) return;
    for (const queryKey of memberRoleQueries(guildId))
      void restartQueries(client, { queryKey, refetchType: refetchType() });
  });
  useRealtimeEvent('guild.announcement.created', announcementChanged);
  useRealtimeEvent('guild.announcement.updated', announcementChanged);
  useRealtimeEvent('guild.announcement.deleted', announcementChanged);
  useRealtimeEvent('guild.disbanded', ({ data }) => {
    if (data.guild_id !== guildId) return;
    void client.invalidateQueries({ queryKey: guildKeys.mine() });
    void client.invalidateQueries({ queryKey: guildKeys.detail(guildId), refetchType: 'none' });
    onDisbanded();
  });
  return null;
}
