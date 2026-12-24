import { useRef, useState } from 'react';
import { ApiError, errorMessage, keepsIdempotencyKey } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { roleCopy as copy } from '../copy';
import { useEnableCharacter, useReadMeState, useRoleRetryAt, useSwitchCharacter } from '../queries';
import { useRetrySeconds } from './use-retry-seconds';

type Action = 'switch' | 'enable';

interface Attempt {
  id: string;
  action: Action;
  /** 沒有值代表還在送出。 */
  error?: string;
}

function failure(action: Action, error: unknown) {
  if (error instanceof ApiError && error.status < 500) return errorMessage(error);
  return action === 'switch' ? copy.switchFailed : copy.enableFailed;
}

/** 在會員選單切換或啟用角色。只保留最近一次操作的狀態，錯誤顯示在該角色下方。 */
export function useRoleActions(account: string) {
  const readMe = useReadMeState();
  const { mutateAsync: change } = useSwitchCharacter(account);
  const { mutateAsync: enable } = useEnableCharacter();
  const online = useOnline();
  const limited = useRetrySeconds(useRoleRetryAt()) > 0;
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  // 直接重試同一個操作才沿用冪等鍵。期間做過其他操作後，沿用原鍵只會得到第一次的結果。
  const retry = useRef<{ id: string; action: Action; key: string } | null>(null);

  async function send(action: Action, id: string) {
    const previous = retry.current;
    const key =
      previous?.id === id && previous.action === action ? previous.key : crypto.randomUUID();
    retry.current = { id, action, key };
    setAttempt({ id, action });
    try {
      await (action === 'switch' ? change : enable)({ id, key });
      retry.current = null;
      return true;
    } catch (error) {
      if (!keepsIdempotencyKey(error)) retry.current = null;
      setAttempt({ id, action, error: failure(action, error) });
      return false;
    }
  }

  async function run(action: Action, id: string) {
    if (!(await send(action, id))) return;
    const { data } = readMe();
    // 後端啟用角色時不會選為目前角色。沒有目前角色的會員還要再切換一次。
    const unassigned = data?.account.id === account && !data.character;
    if (action === 'enable' && unassigned && !(await send('switch', id))) return;
    setAttempt(null);
  }

  return {
    attempt,
    pending: attempt !== null && attempt.error === undefined,
    blocked: !online || limited,
    run: (action: Action, id: string) => {
      void run(action, id);
    },
    clear: () => {
      retry.current = null;
      setAttempt(null);
    },
  };
}
