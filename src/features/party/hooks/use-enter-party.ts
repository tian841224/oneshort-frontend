import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { ApiError, errorMessage } from '../../../shared/api';
import { useReadMeState } from '../../identity';
import { entryCopy as copy } from '../copy';
import { enteringParty, partyKeys, useReadParty } from '../queries';
import { lobbyFilters } from '../rules';

const roomPath = (partyId: string) => '/parties/' + partyId;

/** 前往房間頁，已經在這間房時不動作。從大廳或參與紀錄進入時記下來源，回去時才能恢復。 */
export function useEnterParty() {
  const router = useRouter();
  const client = useQueryClient();
  const readMe = useReadMeState();
  return (partyId: string) => {
    const { pathname, search, state } = router.state.location;
    if (pathname === roomPath(partyId)) return;
    const me = readMe();
    const detail =
      me.ready &&
      me.data &&
      client.getQueryState([...partyKeys.detail(partyId), me.data.account.id]);
    if (
      detail &&
      detail.status === 'success' &&
      !detail.isInvalidated &&
      detail.fetchStatus === 'idle'
    )
      enteringParty.add(detail);
    void router.navigate({
      to: '/parties/$partyId',
      params: { partyId },
      ...(pathname === '/' && {
        state: { lobby: lobbyFilters(search) },
        // 手機從預覽進房時取代預覽，返回時直接回到列表。
        replace: state.partyPreview !== undefined,
      }),
      ...(pathname === '/me/parties' &&
        search.view === 'history' && { state: { partyHistory: true } }),
    });
  };
}

/**
 * 從大廳以外的地方進房前，先確認房間還能進入。可以進入時為 undefined，否則為要顯示的原因。
 * 密碼房視為可以進入，由房間頁接著要求密碼。已經在這間房時不必確認，房間頁會顯示目前的狀態。
 * allowClosed 時，已關閉但還看得到的房間也可以進入。
 */
export function useCheckParty({ allowClosed = false } = {}) {
  const router = useRouter();
  const readParty = useReadParty();
  return async (partyId: string, account: string) => {
    if (router.state.location.pathname === roomPath(partyId)) return undefined;
    try {
      const { status } = await readParty(partyId, account);
      return status === 'CLOSED' && !allowClosed ? copy.closed : undefined;
    } catch (error) {
      return error instanceof ApiError && error.code === 'PARTY_PASSWORD_REQUIRED'
        ? undefined
        : errorMessage(error);
    }
  };
}
