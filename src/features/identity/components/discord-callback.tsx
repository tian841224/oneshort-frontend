import { type SyntheticEvent, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage, notifySessionChanged, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { discordCopy, identityCopy, linkCopy, quickCopy } from '../copy';
import { callbackCopy } from '../callback-copy';
import {
  clearRedirect,
  type DiscordFailure,
  discordFailure,
  isLinking,
  storedReturnPath,
  useDiscordRedirect,
} from '../hooks/use-discord-redirect';
import { useMemberFields } from '../hooks/use-member-fields';
import { useDiscordCallback, useDiscordUpgrade, useLinkDiscord } from '../callback/queries';
import { isUncertain } from '../queries';
import { DiscordGlyph } from './discord-glyph';
import { useIdentityPrompt } from './identity-provider';
import { MemberFields } from './profile-fields';

type Login = components['schemas']['IdentityDiscordLoginResponse'];

function UpgradeDialog({
  grant,
  onDone,
  onRefused,
  onClose,
}: {
  grant: Login & { upgrade_id: string };
  onDone: () => void;
  /** 回傳 true 表示已改由其他畫面處理，表單不必顯示錯誤。 */
  onRefused: (error: unknown) => boolean;
  onClose: () => void;
}) {
  const id = useId();
  const form = useMemberFields(true, grant.character);
  const { upgrade, retryAt } = useDiscordUpgrade();
  const online = useOnline();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const seconds = Math.max(useRetrySeconds(retryAt), form.profile.jobSeconds);
  const ready = online && form.valid && !pending && !seconds;

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const character = ready && form.read();
    if (!character) return;
    setPending(true);
    setError(undefined);
    try {
      await upgrade({ ...character, upgrade_id: grant.upgrade_id });
      onDone();
    } catch (cause) {
      setPending(false);
      if (!form.report(cause) && !onRefused(cause)) setError(errorMessage(cause));
    }
  }
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={quickCopy.confirmProfile}
      busy={pending}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="secondary"
            className="enabled:text-action"
            disabled={pending}
            onClick={onClose}
          >
            {identityCopy.cancel}
          </Button>
          <Button type="submit" form={id} disabled={!ready}>
            {seconds
              ? commonCopy.retryIn(seconds)
              : pending
                ? quickCopy.upgrading
                : quickCopy.confirmUpgrade}
          </Button>
        </>
      }
    >
      <form
        id={id}
        autoComplete="off"
        noValidate
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <MemberFields id={id} form={form} submitting={pending} />
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        {!online && <p role="status">{commonCopy.offline}</p>}
      </form>
    </ResponsiveDialog>
  );
}

function ExpiredDialog({ returnTo, onClose }: { returnTo: string; onClose: () => void }) {
  const { redirect, leaving, seconds } = useDiscordRedirect();
  const online = useOnline();
  const [error, setError] = useState<string>();
  async function authorize() {
    setError(undefined);
    try {
      await redirect(returnTo);
    } catch (cause) {
      setError(discordCopy[discordFailure(cause)]);
    }
  }
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={callbackCopy.expired}
      busy={leaving}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="secondary"
            className="enabled:text-action"
            disabled={leaving}
            onClick={onClose}
          >
            {identityCopy.cancel}
          </Button>
          <Button
            disabled={!online || leaving || seconds > 0}
            onClick={() => {
              void authorize();
            }}
          >
            {seconds ? commonCopy.retryIn(seconds) : callbackCopy.reauthorize}
          </Button>
        </>
      }
    >
      <p className="py-1 text-lg leading-6.5">
        {callbackCopy.guestKept}
        <br />
        {callbackCopy.reauthorizeHint}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      {!online && <p role="status">{commonCopy.offline}</p>}
    </ResponsiveDialog>
  );
}

export function DiscordCallback({
  search,
  onRead,
  onLeave,
  onFailed,
}: {
  /** 原始查詢字串。授權碼不經路由解析，否則看似數字的內容會被改寫。 */
  search: string;
  /** 讀完參數後立即呼叫，由路由清掉網址上的授權碼。 */
  onRead: () => void;
  onLeave: (returnTo: string) => void;
  onFailed: (failure: DiscordFailure, returnTo: string) => void;
}) {
  const { me, completeLogin, completeLink, rejectLink } = useIdentityPrompt();
  const exchange = useDiscordCallback();
  const link = useLinkDiscord();
  const [linking] = useState(isLinking);
  const [returnTo] = useState(storedReturnPath);
  const [grant, setGrant] = useState<(Login & { upgrade_id: string }) | null>(null);
  const [expired, setExpired] = useState(false);
  const started = useRef(false);
  const mounted = useRef(false);

  function leave() {
    clearRedirect();
    onLeave(returnTo);
  }
  function fail(failure: DiscordFailure) {
    clearRedirect();
    onFailed(failure, returnTo);
  }
  function finish(actor: Pick<Login, 'account' | 'character'>) {
    completeLogin(actor);
    leave();
  }

  async function finishLink(body: { code: string; state: string }) {
    try {
      await link(body);
      if (mounted.current) completeLink();
    } catch (error) {
      if (!mounted.current) return;
      const code = error instanceof ApiError ? error.code : undefined;
      // 登入已過期或已不是會員時，會開啟登入視窗說明。
      if (code !== 'ACCESS_SESSION_REQUIRED' && code !== 'ACCESS_MEMBER_REQUIRED') {
        if (isUncertain(error) && code !== 'IDENTITY_DISCORD_UNAVAILABLE')
          rejectLink(callbackCopy.unconfirmed, callbackCopy.unconfirmedTitle);
        else rejectLink(errorMessage(error));
      }
    }
    if (mounted.current) leave();
  }

  const start = useEffectEvent(async () => {
    const params = new URLSearchParams(search);
    onRead();
    const code = params.get('code');
    const state = params.get('state');
    const refused = params.get('error');
    if (refused && refused !== 'access_denied') {
      if (linking) {
        rejectLink(ERROR_MESSAGES.IDENTITY_OAUTH_FAILED ?? linkCopy.openFailed);
        leave();
      } else fail('failed');
      return;
    }
    // 在 Discord 按了取消，或重新整理已清掉參數的頁面。
    if (refused || !code || !state) {
      leave();
      return;
    }
    if (linking) {
      await finishLink({ code, state });
      return;
    }
    try {
      const login = await exchange({ code, state });
      if (!mounted.current) return;
      if (login.upgrade_id) setGrant({ ...login, upgrade_id: login.upgrade_id });
      else finish(login);
    } catch (error) {
      // 沒有收到完整回應時，後端可能已換了身分。
      if (!(error instanceof ApiError) || error.status >= 500) notifySessionChanged();
      if (mounted.current) fail(discordFailure(error));
    }
  });
  useEffect(() => {
    mounted.current = true;
    // 授權碼只能用一次，開發模式重跑 effect 時不能重送。
    if (!started.current) {
      started.current = true;
      void start();
    }
    return () => {
      mounted.current = false;
    };
  }, []);

  // 升級回應遺失但已成功，或在其他分頁換了身分時，原本的授權已不適用。
  const replaced =
    grant !== null &&
    me.isSuccess &&
    me.fetchStatus === 'idle' &&
    (me.data?.account.kind !== 'GUEST' || me.data.account.id !== grant.account.id);
  const abandon = useEffectEvent(leave);
  useEffect(() => {
    if (replaced) abandon();
  }, [replaced]);

  function refuse(error: unknown) {
    if (!(error instanceof ApiError) || error.status >= 500) {
      notifySessionChanged();
      return false;
    }
    switch (error.code) {
      case 'IDENTITY_OAUTH_STATE_INVALID':
        notifySessionChanged();
        setExpired(true);
        return true;
      case 'ACCESS_SESSION_REQUIRED':
        leave();
        return true;
      case 'IDENTITY_ACCOUNT_BANNED':
      case 'IDENTITY_DISCORD_TAKEN':
      case 'IDENTITY_OAUTH_FAILED':
        fail(discordFailure(error));
        return true;
      default:
        return false;
    }
  }

  if (expired) return <ExpiredDialog returnTo={returnTo} onClose={leave} />;
  if (grant) {
    return (
      <UpgradeDialog
        grant={grant}
        // 原地升級必須保留原帳號與角色。以原訪客核對重讀的身分，不採用回應中的識別值。
        onDone={() => {
          finish({ ...grant, account: { ...grant.account, kind: 'MEMBER' } });
        }}
        onRefused={refuse}
        onClose={leave}
      />
    );
  }
  return (
    <div
      role="status"
      className="flex min-h-full flex-col items-center justify-center gap-4 text-title"
    >
      <span className="grid size-15 place-items-center rounded-full bg-discord text-white">
        <DiscordGlyph size={32} />
      </span>
      <h1 className="text-base font-bold">
        {linking ? callbackCopy.completingLink : callbackCopy.completing}
      </h1>
    </div>
  );
}
