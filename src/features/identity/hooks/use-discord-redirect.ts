import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../shared/api';
import { discordCopy, linkCopy } from '../copy';
import { confirmMember, useDiscordAuthorize } from '../queries';
import { isDiscordUrl, returnPath } from '../rules';
import { useRetrySeconds } from './use-retry-seconds';

const storageKey = 'oneshort.return-to';
const intentKey = 'oneshort.discord-intent';

type Intent = Parameters<typeof useDiscordAuthorize>[0];

/** unconfirmed 表示沒收到後端的明確結果，登入可能其實已成功。 */
export type DiscordFailure = 'failed' | 'unavailable' | 'banned' | 'unconfirmed';

export function discordFailure(error: unknown): DiscordFailure {
  if (!(error instanceof ApiError)) return 'unconfirmed';
  if (error.code === 'IDENTITY_ACCOUNT_BANNED') return 'banned';
  if (error.code === 'IDENTITY_DISCORD_UNAVAILABLE' || error.status === 429) return 'unavailable';
  return error.status >= 500 && error.code !== 'IDENTITY_OAUTH_FAILED' ? 'unconfirmed' : 'failed';
}

export function storedReturnPath() {
  try {
    return returnPath(sessionStorage.getItem(storageKey), window.location.origin);
  } catch {
    return '/';
  }
}

/** 從 Discord 返回時的網址沒有用途，要靠離開前的紀錄分辨登入和綁定。 */
export function isLinking() {
  try {
    return sessionStorage.getItem(intentKey) === 'link';
  } catch {
    return false;
  }
}

export function clearRedirect() {
  try {
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(intentKey);
  } catch {
    // 瀏覽器停用儲存空間時本來就沒有紀錄。
  }
}

/** 使用者按停止或由 Discord App 接手時，頁面會留在原處，而且不會收到通知。 */
const leaveTimeout = 5000;

/** 前往 Discord 授權。只把站內返回路徑與用途留在本分頁，授權狀態由後端的 cookie 保存。 */
export function useDiscordRedirect(intent: Intent = 'login') {
  const { authorize, retryAt } = useDiscordAuthorize(intent);
  const [leaving, setLeaving] = useState(false);
  const mounted = useRef(false);
  const timer = useRef<number>(undefined);
  useEffect(() => {
    mounted.current = true;
    // 在 Discord 按上一頁時，瀏覽器可能原樣還原離開前的畫面，按鈕須恢復可用。
    function restore() {
      window.clearTimeout(timer.current);
      setLeaving(false);
    }
    window.addEventListener('pageshow', restore);
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  /** confirmed 在取得授權網址後核對，不成立就留在原頁並回傳 false。 */
  async function redirect(
    returnTo?: string,
    confirmed: () => boolean | Promise<boolean> = () => true,
  ) {
    setLeaving(true);
    try {
      const url = await authorize();
      const allowed = await confirmed();
      // 等待期間換了身分或關閉畫面，就不再離開目前的頁面。
      if (!mounted.current) return false;
      if (!allowed) {
        setLeaving(false);
        return false;
      }
      if (!isDiscordUrl(url)) throw new Error('授權網址不屬於 Discord');
      const { origin, pathname, search, hash } = window.location;
      try {
        sessionStorage.setItem(
          storageKey,
          returnTo ?? returnPath(pathname + search + hash, origin),
        );
        sessionStorage.setItem(intentKey, intent);
      } catch {
        // 無法記住原頁時，登入後回首頁。
      }
      window.location.assign(url);
      timer.current = window.setTimeout(() => {
        setLeaving(false);
      }, leaveTimeout);
      return true;
    } catch (error) {
      setLeaving(false);
      throw error;
    }
  }
  return { redirect, leaving, seconds: useRetrySeconds(retryAt) };
}

/**
 * 會員前往綁定 Discord。無法前往時留在原處說明。
 * 後端會綁到授權當下登入的帳號，因此離開前要確認仍是 account，避免綁到換人後的帳號。
 */
export function useDiscordLink(account: string) {
  const { redirect, leaving, seconds } = useDiscordRedirect('link');
  const [error, setError] = useState<string>();
  async function go() {
    setError(undefined);
    try {
      const left = await redirect(undefined, () => confirmMember(account));
      if (!left) setError(linkCopy.openFailed);
    } catch (cause) {
      setError(
        discordFailure(cause) === 'unavailable' ? discordCopy.unavailable : linkCopy.openFailed,
      );
    }
  }
  return {
    leaving,
    seconds,
    error,
    clear: () => {
      setError(undefined);
    },
    go: () => {
      void go();
    },
  };
}
