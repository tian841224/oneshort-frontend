import { useQueryClient } from '@tanstack/react-query';
import { createElement, useLayoutEffect, useReducer, useState } from 'react';
import { canRead, restartQueries } from '../../shared/api';
import {
  isRevoked,
  refetchType,
  useRealtimeEvent,
  useRealtimeReset,
  useRealtimeRoom,
  useThrottledReread,
} from '../../shared/realtime';
import {
  clearPreviousAccount,
  loseGuildRole,
  loseRooms,
  partyKeys,
  regainGuildRole,
  revokeGuildParties,
  roomsOf,
} from './access';
import { partyNotification } from './outcome';
import type { Party } from './room';

export const PUBLIC_ROOM = 'parties:public';

interface SubscriptionProps {
  account: string | undefined;
  partyId: string;
  /** 訂閱這間房的隊聊，而不是房間的變動。 */
  chat?: boolean;
  /** 改為訂閱公會，接收會內房間的變動。 */
  guild?: string;
  onJoined: () => void;
}

function Subscription({ account, partyId, chat = false, guild, onJoined }: SubscriptionProps) {
  const client = useQueryClient();
  const room = guild ? 'guild:' + guild : 'party:' + partyId + (chat ? ':chat' : '');
  useRealtimeRoom(room, onJoined, (code) => {
    if (
      ![
        'ACCESS_FORBIDDEN',
        'ACCESS_MEMBER_REQUIRED',
        'ACCESS_SESSION_REQUIRED',
        'GUILD_FORBIDDEN',
        'GUILD_NOT_FOUND',
        'GUILD_MEMBER_NOT_FOUND',
        'PARTY_NOT_FOUND',
        'PARTY_PASSWORD_REQUIRED',
        'IDENTITY_ACCOUNT_BANNED',
      ].includes(code) ||
      !account
    )
      return;
    if (guild) revokeGuildParties(client, account, (id) => id === guild);
    else
      loseRooms(
        client,
        account,
        chat ? 'chat' : 'subscription',
        roomsOf((id) => id === partyId),
      );
  });
  return null;
}

/** 有拒絕回呼的訂閱在重連時會先解除。只重建訂閱，保留正在瀏覽的內容及對話。 */
export function PartySubscription(props: SubscriptionProps) {
  const [connection, reset] = useReducer((n: number) => n + 1, 0);
  useRealtimeReset(reset);
  return createElement(Subscription, { ...props, key: connection });
}

/**
 * 房間有變動時呼叫。隱藏期間只有訂閱這間房才收得到，而且加入與離隊可能沒有 party.updated，
 * 因此每一種事件都要處理。
 */
export function useRoomChanged(changed: (data: { party_id: string; revision: number }) => void) {
  function handle({ data }: { data: { party_id: string; revision: number } }) {
    changed(data);
  }
  useRealtimeEvent('parties.changed', handle);
  useRealtimeEvent('party.updated', handle);
  useRealtimeEvent('party.member_joined', handle);
  useRealtimeEvent('party.member_left', handle);
  useRealtimeEvent('party.status_changed', handle);
  useRealtimeEvent('party.closed', handle);
}

/** 公開房間有變動時重讀列表。 */
export function usePartyListEvents() {
  const schedule = useThrottledReread(partyKeys.lists());
  useRealtimeRoom(PUBLIC_ROOM, schedule);
  useRealtimeEvent('parties.changed', ({ room }) => {
    if (room === PUBLIC_ROOM) schedule();
  });
  // 列表顯示房主與隊員的角色資料，本人的角色可能在其中。
  useRealtimeEvent('character.updated', schedule);
}

/**
 * 會籍及隊伍使用同一個撤銷範圍。幹部專屬訂閱被撤銷時仍可當一般會員。
 * 後端對一次降職送出幹部房撤銷，以及公會與帳號各一則職務變動，demote 會收到多次。
 */
export function useGuildRevoked(
  account: string | undefined,
  revoke: (matches: (id: string) => boolean) => void,
  demote: (guild: string) => void,
) {
  useRealtimeEvent('guild.member_role_changed', ({ data }) => {
    if (data.account_id === account && data.role === 'MEMBER') demote(data.guild_id);
  });
  useRealtimeEvent('guild.disbanded', ({ data }) => {
    revoke((id) => id === data.guild_id);
  });
  useRealtimeEvent('guild.member_left', ({ data }) => {
    if (data.account_id === account) revoke((id) => id === data.guild_id);
  });
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    const rooms = [data.room, ...(data.rooms ?? [])];
    const prefixes = data.room_prefixes ?? [];
    if (
      prefixes.some((prefix) => 'guild:'.startsWith(prefix) || /^guild:[^:]+$/.test(prefix)) ||
      rooms.some((room) => room && /^guild:[^:]+$/.test(room))
    )
      revoke((id) => isRevoked(data, 'guild:' + id));
    const named = [...rooms, ...prefixes].map((name) => name && /^guild:([^:]+):/.exec(name)?.[1]);
    for (const id of new Set(named))
      if (id && isRevoked(data, 'guild:' + id + ':officers') && !isRevoked(data, 'guild:' + id))
        demote(id);
  });
}

/** 閒置提醒常駐，房間頁與聊天尚未掛載時也要撤下失效的內容。 */
export function useIdleEvents(current: string | null | undefined) {
  const client = useQueryClient();
  // 重驗期間仍接收原帳號的撤權，避免確認同一人後恢復已失效的資料。
  const [account, setAccount] = useState(current);
  if (current !== undefined && current !== account) setAccount(current);
  useLayoutEffect(() => {
    if (account !== undefined) clearPreviousAccount(client, account);
  }, [client, account]);
  useGuildRevoked(
    account ?? undefined,
    (lost) => {
      if (account) revokeGuildParties(client, account, lost);
    },
    (guild) => {
      if (account) loseGuildRole(client, account, guild);
    },
  );
  useRealtimeEvent('guild.member_role_changed', ({ data }) => {
    if (!account || data.account_id !== account || data.role === 'MEMBER') return;
    regainGuildRole(client, account, data.guild_id);
    // 公會幹部可以管理別人帶的房間，開著的房間重讀後才知道。
    void client.invalidateQueries({
      queryKey: partyKeys.details(),
      refetchType: refetchType(),
      predicate: canRead,
    });
  });
  useRealtimeReset(() => {
    if (account) regainGuildRole(client, account);
  });
  useRealtimeEvent('subscription.revoked', ({ data }) => {
    if (!account) return;
    const names = [data.room, ...(data.rooms ?? []), ...(data.room_prefixes ?? [])];
    const lost = (id: string) => isRevoked(data, 'party:' + id);
    if (names.some((name) => name && ('party:'.startsWith(name) || /^party:[^:]+$/.test(name))))
      loseRooms(client, account, 'subscription', roomsOf(lost));
    loseRooms(
      client,
      account,
      'chat',
      roomsOf((id) => isRevoked(data, 'party:' + id + ':chat')),
    );
  });
  useRealtimeEvent('notification.created', ({ data }) => {
    const notification = partyNotification(data);
    if (notification?.type !== 'party.idle_warning') return;
    for (const queryKey of [partyKeys.idleWarnings(), partyKeys.detail(notification.party_id)])
      void restartQueries(client, { queryKey, refetchType: refetchType() });
  });
}

/** 房間有更新的版本時重讀詳情。事件由訂閱中的房間送來，onChanged 可以一併重讀其他內容。 */
export function usePartyChanges(
  { id, revision }: { id: Party['id']; revision: Party['revision'] | undefined },
  onChanged?: () => void,
) {
  const client = useQueryClient();
  function reread() {
    onChanged?.();
    return client.invalidateQueries({
      queryKey: partyKeys.detail(id),
      refetchType: refetchType(),
    });
  }
  useRoomChanged((data) => {
    if (revision !== undefined && data.party_id === id && data.revision > revision) void reread();
  });
  return reread;
}
