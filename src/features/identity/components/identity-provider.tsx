import { createContext, useContext, useEffect, useId, type PropsWithChildren } from 'react';
import { useCharacterEvents } from '../events';
import { useIdentityFlow, type Entry, type Resume } from '../hooks/use-identity-flow';
import { useMe } from '../queries';
import { IdentityDialog } from './identity-dialog';

const PromptContext = createContext<ReturnType<typeof useIdentityFlow> | null>(null);

export function IdentityProvider({ children }: PropsWithChildren) {
  const flow = useIdentityFlow();
  useCharacterEvents();
  return (
    <PromptContext value={flow}>
      {children}
      <IdentityDialog flow={flow} />
    </PromptContext>
  );
}

export function useIdentityPrompt() {
  const flow = useContext(PromptContext);
  if (!flow) throw new Error('請在 IdentityProvider 內使用身分引導');
  return flow;
}

/**
 * 接續時由來源以原目標 ID 重讀現況，再決定是否執行操作。卸載時一併取消等待身分的請求。
 * returnTo 是前往 Discord 登入後的返回位置，省略時回到目前的頁面。
 */
export function useRequestIdentity() {
  const { request, cancelSource } = useIdentityPrompt();
  const source = useId();
  useEffect(
    () => () => {
      cancelSource(source);
    },
    [cancelSource, source],
  );
  return (resume?: Resume, entry: Entry = 'quick', returnTo?: string) => {
    request(resume, entry, source, returnTo);
  };
}

/** 沒有重讀身分，也沒有開啟登入或建角等視窗。不是由使用者按下的接續操作要等到這時才開始。 */
export function useIdentitySettled() {
  const { step } = useIdentityPrompt();
  const { fetchStatus } = useMe();
  return step === 'closed' && fetchStatus === 'idle';
}
