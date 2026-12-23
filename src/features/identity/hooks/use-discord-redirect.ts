import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../shared/api';
import { useDiscordAuthorize } from '../queries';
import { isDiscordUrl, returnPath } from '../rules';
import { useRetrySeconds } from './use-retry-seconds';

const storageKey = 'oneshort.return-to';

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

export function clearReturnPath() {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // 瀏覽器停用儲存空間時本來就沒有紀錄。
  }
}

/** 使用者按停止或由 Discord App 接手時，頁面會留在原處，而且不會收到通知。 */
const leaveTimeout = 5000;

/** 前往 Discord 授權。只把站內返回路徑留在本分頁，授權狀態由後端的 cookie 保存。 */
export function useDiscordRedirect() {
  const { authorize, retryAt } = useDiscordAuthorize();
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

  /** confirmed 在取得授權網址後核對，回傳 false 就留在原頁。 */
  async function redirect(returnTo?: string, confirmed = () => true) {
    setLeaving(true);
    try {
      const url = await authorize();
      // 等待期間換了身分或關閉畫面，就不再離開目前的頁面。
      if (!mounted.current) return;
      if (!confirmed()) {
        setLeaving(false);
        return;
      }
      if (!isDiscordUrl(url)) throw new Error('授權網址不屬於 Discord');
      const { origin, pathname, search, hash } = window.location;
      try {
        sessionStorage.setItem(
          storageKey,
          returnTo ?? returnPath(pathname + search + hash, origin),
        );
      } catch {
        // 無法記住原頁時，登入後回首頁。
      }
      window.location.assign(url);
      timer.current = window.setTimeout(() => {
        setLeaving(false);
      }, leaveTimeout);
    } catch (error) {
      setLeaving(false);
      throw error;
    }
  }
  return { redirect, leaving, seconds: useRetrySeconds(retryAt) };
}
