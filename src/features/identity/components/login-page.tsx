import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { discordCopy, identityCopy } from '../copy';
import type { DiscordFailure } from '../hooks/use-discord-redirect';
import { useIdentityPrompt } from './identity-provider';

/** 登入頁本身沒有內容，只開啟登入視窗。視窗結束，或已是會員且沒有失敗原因時離開。 */
export function LoginPage({
  failure: received,
  returnTo,
  onRead,
  onLeave,
}: {
  failure: DiscordFailure | undefined;
  returnTo: string;
  /** 收到失敗原因後呼叫，由路由清掉瀏覽紀錄裡的原因，之後再回到這頁不會看到過期的訊息。 */
  onRead: () => void;
  onLeave: () => void;
}) {
  const { me, step, openLogin, cancelSource } = useIdentityPrompt();
  const source = useId();
  const [failure] = useState(received);
  const opened = useRef(false);
  const kind = me.data?.account.kind;
  const settled = me.isSuccess && me.fetchStatus === 'idle';
  // 沒收到結果而身分已是會員時，登入多半已成功，不能顯示失敗。
  const notifyMember = failure !== undefined && failure !== 'unconfirmed';

  const read = useEffectEvent(() => {
    if (received) onRead();
  });
  useEffect(() => {
    read();
  }, []);
  useEffect(
    () => () => {
      cancelSource(source);
    },
    [cancelSource, source],
  );
  useEffect(() => {
    if (step !== 'closed') opened.current = true;
    else if (opened.current || (settled && kind === 'MEMBER' && !notifyMember)) onLeave();
    else if (settled || me.isError)
      openLogin({ source, returnTo, notice: failure && discordCopy[failure], notifyMember });
  });
  return <h1 className="sr-only">{identityCopy.login}</h1>;
}
