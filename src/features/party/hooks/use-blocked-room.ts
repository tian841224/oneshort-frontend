import { useEffect, useEffectEvent, useState } from 'react';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { confirmedMe, useIdentitySettled, useMe } from '../../identity';
import { lobbyCopy as copy, outcomeCopy } from '../copy';
import type { BlockedRoom } from '../room';
import type { PartyEntry } from './use-party-entry';

/** 只需說明的原因。其他原因要接著輸入密碼。 */
const notices = {
  closed: ERROR_MESSAGES.PARTY_NOT_FOUND,
  removed: outcomeCopy.removed(''),
  private: copy.passwordRequired,
  locked: undefined,
  expired: undefined,
} satisfies Record<BlockedRoom['reason'], string | undefined>;

/**
 * 處理從房間頁退回大廳的房間：說明原因，或要求輸入密碼。每次退回只處理一次，
 * 掛載後就由 onRead 清除瀏覽紀錄，重新整理或返回大廳時不重複。
 */
export function useBlockedRoom(
  received: BlockedRoom | undefined,
  {
    busy,
    onRead,
    enter,
  }: {
    /** 使用者在大廳還有進行中的操作或尚未結束的說明。等結束後才要求，不疊在上面。 */
    busy: boolean;
    onRead: () => void;
    enter: PartyEntry['enter'];
  },
) {
  const [room, setRoom] = useState(received);
  const [asking, setAsking] = useState<{ id: string; reason: 'locked' | 'expired' }>();
  const me = confirmedMe(useMe());
  const settled = useIdentitySettled();
  const reason = room?.reason;
  const waiting = reason === 'locked' || reason === 'expired' ? reason : undefined;
  if (room && waiting && settled && !busy) {
    // 看房途中登入已失效，但分頁還沒收到通知。不主動要求登入，只說明原因。
    const lapsed = waiting === 'expired' && !me;
    setRoom(lapsed ? { ...room, reason: 'private' } : undefined);
    if (!lapsed) setAsking({ id: room.id, reason: waiting });
  }

  const read = useEffectEvent(() => {
    if (received) onRead();
  });
  useEffect(() => {
    read();
  }, []);
  const ask = useEffectEvent(enter);
  useEffect(() => {
    if (asking) ask(asking.id, asking.reason);
  }, [asking]);

  return {
    notice: room && notices[room.reason],
    clearNotice: () => {
      if (!waiting) setRoom(undefined);
    },
  };
}
