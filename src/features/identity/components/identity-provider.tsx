import { createContext, useContext, useEffect, useId, type PropsWithChildren } from 'react';
import { useIdentityFlow, type Entry, type Resume } from '../hooks/use-identity-flow';
import { IdentityDialog } from './identity-dialog';

const PromptContext = createContext<ReturnType<typeof useIdentityFlow> | null>(null);

export function IdentityProvider({ children }: PropsWithChildren) {
  const flow = useIdentityFlow();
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

/** 接續時由來源以原目標 ID 重讀現況，再決定是否執行操作。卸載時一併取消等待身分的請求。 */
export function useRequestIdentity() {
  const { request, cancelSource } = useIdentityPrompt();
  const source = useId();
  useEffect(
    () => () => {
      cancelSource(source);
    },
    [cancelSource, source],
  );
  return (resume?: Resume, entry: Entry = 'choice') => {
    request(resume, entry, source);
  };
}
