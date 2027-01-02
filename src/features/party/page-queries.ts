import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { canRead, readCurrent, readCurrentItems, usePages } from '../../shared/api';
import { refetchType } from '../../shared/realtime';
import { confirmedMe, useMe } from '../identity';
import { canManageParty, denied, freelyVisible, partyKeys } from './access';
import { getHistory, getPendingApplications } from './api';
import {
  accountOf,
  enteringParty,
  isNotFound,
  JUST_READ_MS,
  type Target,
  usePartyOptions,
  usePartyWrites,
  useReadAs,
  useReadParty,
} from './queries';
import { callRoom } from './room-calls';

// 房間頁與我的隊伍才需要的查詢，隨頁面下載。
export function useParty(partyId: string) {
  const client = useQueryClient();
  const me = useMe();
  // 背景身分重試時繼續觀察原查詢，讓進行中的請求等到核對結束才採用或丟棄。
  const account = accountOf(me.data);
  const confirmed = confirmedMe(me) !== undefined;
  const options = usePartyOptions()(partyId, account);
  const detail = client.getQueryState(options.queryKey);
  const entering = detail && enteringParty.has(detail);
  useLayoutEffect(() => {
    if (entering) enteringParty.delete(detail);
  }, [detail, entering]);
  const room = useQuery({
    ...options,
    staleTime: (query) => (entering || freelyVisible(query.state.data) ? JUST_READ_MS : 0),
    enabled: (query) => !me.isPending && canRead(query),
  });
  // 聊天室多半已經訂閱公會，再訂閱不會通知成功。開始接收變動前的改變，靠第一次讀到公會房後補讀。
  const caughtUp = useRef(false);
  const catchUp = useEffectEvent(() => {
    if (caughtUp.current) return;
    caughtUp.current = true;
    void client.invalidateQueries({ queryKey: options.queryKey, refetchType: refetchType() });
  });
  const guild = room.data?.scope === 'GUILD';
  useEffect(() => {
    if (guild) catchUp();
  }, [guild]);
  // 受保護的內容只採用這次進房後的核對結果。背景重讀暫時失敗仍可查看。
  const [verified, setVerified] = useState<{ account: string | null; id: string }>();
  if (verified && (verified.account !== account || verified.id !== partyId || !room.data))
    setVerified(undefined);
  if (
    !verified &&
    room.data &&
    confirmed &&
    account !== undefined &&
    room.isSuccess &&
    (room.isFetchedAfterMount || (entering && !room.isStale))
  )
    setVerified({ account, id: partyId });
  if (room.data && !freelyVisible(room.data) && (!confirmed || !verified))
    return { ...room, data: undefined, isPending: !room.isError && !me.isError };
  return room;
}

export function usePendingApplications(partyId: string, account: string | undefined) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.applications(partyId), account ?? null],
    queryFn: ({ signal }) =>
      readAs(account, partyKeys.applications(partyId), signal, () =>
        getPendingApplications(partyId, signal),
      ),
    enabled: (query) => account !== undefined && canRead(query),
  });
}

/** 只有管理者能讀取，其他人的 account 傳 undefined。 */
export function useApplicationQueue(partyId: string, account: string | undefined) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.queue(partyId), account ?? null],
    queryFn: ({ client, queryKey, signal }) =>
      callRoom(client, account ?? null, 'partyListApplications', [partyId, signal], {
        queryKey,
        through: (send) => readAs(account, partyKeys.queue(partyId), signal, send),
      }),
    // 詳情仍允許管理時由使用者手動重試，避免訂閱成功後再次觸發拒絕。
    enabled: (query) => account !== undefined && canRead(query) && !denied(query.state.error),
  });
}

/** 帳號所有角色的待審申請。未登入時 account 為 undefined，不讀取。 */
export function useMyApplications(account: string | undefined) {
  const readAs = useReadAs();
  return useQuery({
    queryKey: [...partyKeys.myApplications(), account ?? null],
    queryFn: ({ client, queryKey, signal }) =>
      readCurrentItems(client, queryKey, () =>
        readAs(account, partyKeys.myApplications(), signal, () =>
          getPendingApplications(undefined, signal),
        ),
      ),
    enabled: (query) => account !== undefined && canRead(query),
  });
}

export function useMyHistory(account: string) {
  const client = useQueryClient();
  const readAs = useReadAs();
  const queryKey = [...partyKeys.myHistory(), account];
  return usePages(queryKey, (cursor, signal) =>
    readCurrent(client, queryKey, () =>
      readAs(account, partyKeys.myHistory(), signal, () => getHistory(cursor, signal)),
    ),
  );
}

/** 關房回覆找不到隊伍，重讀後房間仍可管理，或沒有讀到結果。 */
export class CloseUnconfirmed extends Error {}

/** 關閉房間。房間已經關閉或看不到，都和關閉成功相同。 */
export function useCloseParty() {
  const { close } = usePartyWrites();
  const read = useReadParty();
  return async (target: Target) => {
    try {
      await close(target);
    } catch (error) {
      // 房間隱藏時，不是房主也是相同的錯誤。房間已經收起並重讀，由那次重讀決定結果。
      if (!isNotFound(error)) throw error;
      let party;
      try {
        party = await read(target.partyId, target.account);
      } catch (reason) {
        if (isNotFound(reason)) return;
        throw new CloseUnconfirmed(undefined, { cause: reason });
      }
      if (party.status === 'CLOSED') return;
      throw canManageParty(party) ? new CloseUnconfirmed(undefined, { cause: error }) : error;
    }
  };
}
