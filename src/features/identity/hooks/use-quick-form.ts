import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage } from '../../../shared/api';
import { ERROR_MESSAGES, UNKNOWN_ERROR_MESSAGE } from '../../../shared/i18n/error-messages';
import { useOnline } from '../../../shared/ui/connectivity';
import { useQuickAuth } from '../queries';
import { isPin, loginAccount } from '../rules';
import { discordCopy } from '../copy';
import { discordFailure, useDiscordRedirect } from './use-discord-redirect';
import type { useIdentityFlow } from './use-identity-flow';
import { useMemberFields } from './use-member-fields';
import { useRetrySeconds } from './use-retry-seconds';

type QuickRequest = components['schemas']['IdentityQuickLoginRequest'];
type Credentials = Pick<QuickRequest, 'account_name' | 'pin'>;
type Intent = components['schemas']['IdentityQuickLoginIntent'];

function errorField(error: ApiError) {
  switch (error.code) {
    case 'IDENTITY_ACCOUNT_NAME_INVALID':
    case 'IDENTITY_ACCOUNT_NAME_TAKEN':
      return 'account_name';
    case 'IDENTITY_INVALID_CREDENTIALS':
    case 'IDENTITY_PIN_INVALID':
      return 'pin';
  }
}

export function useQuickForm(flow: ReturnType<typeof useIdentityFlow>) {
  const [intent, setIntent] = useState<Intent>(flow.intent);
  const [confirming, setConfirming] = useState<'login' | 'discord' | null>(null);
  const [editingRole, setEditingRole] = useState(false);
  const [sendingForm, setSendingForm] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [notice, setNotice] = useState(flow.notice);
  const [throttled, setThrottled] = useState(false);
  const sending = useRef(false);
  const lookup = useRef<{ scope: string } | null>(null);
  // 來源卸載或換人不會經過取消按鈕，舊查詢也不能影響下次註冊的倒數。
  useEffect(() => {
    return () => {
      lookup.current = null;
    };
  }, []);
  const online = useOnline();
  const discord = useDiscordRedirect();
  const busy = sendingForm || discord.leaving;
  const registering = intent === 'register';
  const upgrading = registering && Boolean(flow.guest);
  const role = useMemberFields(editingRole, flow.guest?.character);
  const auth = useQuickAuth();
  const seconds = useRetrySeconds(
    registering && !editingRole ? Math.max(auth.retryAt, auth.statusRetryAt) : auth.retryAt,
  );
  const {
    control,
    register,
    setError,
    clearErrors,
    reset,
    getValues,
    formState: { errors },
  } = useForm<Credentials>({
    mode: 'onChange',
    defaultValues: { account_name: flow.accountName ?? '', pin: '' },
  });
  const values = useWatch({ control });
  const available = online && flow.me.isSuccess && flow.me.fetchStatus === 'idle' && !busy;
  const ready = available && !auth.pending && !seconds;
  const canUseDiscord = available && !discord.seconds;
  const canSubmit =
    ready &&
    !errors.account_name &&
    !errors.pin &&
    Boolean(loginAccount(values.account_name ?? '')) &&
    isPin(values.pin ?? '') &&
    (!editingRole || role.valid);

  function report(error: unknown) {
    const pinLimited =
      error instanceof ApiError &&
      error.code === 'IDENTITY_TOO_MANY_ATTEMPTS' &&
      Boolean(error.retryAfterSeconds);
    setThrottled(pinLimited);
    if (pinLimited) return;
    if (error instanceof ApiError) {
      const field = errorField(error);
      if (field) {
        setEditingRole(false);
        setError(field, { type: 'server', message: errorMessage(error) });
        return;
      }
      if (editingRole && role.report(error)) return;
    }
    setFailure(errorMessage(error));
  }

  // 同一次輸入的失焦與送出共用查詢，只有最新呼叫採用結果。重新輸入或重開表單後，即使帳號相同也要另查。
  async function checkAccount(accountName: string) {
    const request = { scope: lookup.current?.scope ?? crypto.randomUUID() };
    lookup.current = request;
    try {
      const status = await auth.status(accountName, request.scope);
      if (request !== lookup.current) return false;
      if (status === 'AVAILABLE') return true;
      setError('account_name', {
        type: 'server',
        message: ERROR_MESSAGES.IDENTITY_ACCOUNT_NAME_TAKEN ?? UNKNOWN_ERROR_MESSAGE,
      });
    } catch (error) {
      if (request === lookup.current) {
        auth.limitStatus(error);
        report(error);
      }
    }
    return false;
  }

  async function submit() {
    if (!canSubmit || sending.current) return;
    const { pin, account_name: raw } = getValues();
    const accountName = loginAccount(raw);
    const character = editingRole ? role.read() : undefined;
    if (!accountName || !isPin(pin) || (editingRole && !character)) return;
    sending.current = true;
    setSendingForm(true);
    setFailure(undefined);
    setNotice(undefined);
    try {
      if (registering && !editingRole && !(await checkAccount(accountName))) return;
      if (!navigator.onLine) return;
      if (upgrading && !editingRole) {
        setEditingRole(true);
        return;
      }
      if (!registering && flow.guest && !confirming) {
        setConfirming('login');
        return;
      }
      // 確認與查詢期間可能已換人，寫入前再比對來源身分。
      const finish = flow.beginQuick(intent);
      if (!finish) return;
      try {
        const result = await auth.submit({ account_name: accountName, pin, intent, ...character });
        finish(result);
      } catch (error) {
        finish();
        setConfirming(null);
        report(error);
      }
    } finally {
      sending.current = false;
      setSendingForm(false);
    }
  }

  async function openDiscord() {
    // 身分未確認時無法判斷是否為訪客，不能略過離開隊伍的提醒。
    if (!canUseDiscord || sending.current || !flow.sourceConfirmed()) return;
    if (flow.guest && !confirming) {
      setConfirming('discord');
      return;
    }
    sending.current = true;
    setNotice(undefined);
    setFailure(undefined);
    try {
      await discord.redirect(flow.returnTo, flow.sourceConfirmed);
    } catch (error) {
      setConfirming(null);
      setNotice(discordCopy[discordFailure(error)]);
    } finally {
      sending.current = false;
    }
  }

  function changeIntent(next: Intent) {
    if (sending.current || intent === next) return;
    lookup.current = null;
    clearErrors();
    setFailure(undefined);
    setIntent(next);
  }

  const accountField = register('account_name', {
    validate: (raw) => Boolean(loginAccount(raw)) || ERROR_MESSAGES.IDENTITY_ACCOUNT_NAME_INVALID,
  });
  return {
    intent,
    registering,
    changeIntent,
    confirming,
    upgrading,
    editingRole,
    role,
    online,
    failure,
    notice,
    busy,
    canUseDiscord,
    discordSeconds: discord.seconds,
    openDiscord: () => {
      void openDiscord();
    },
    canSubmit: confirming === 'discord' ? canUseDiscord : canSubmit,
    seconds:
      confirming === 'discord'
        ? discord.seconds
        : Math.max(seconds, editingRole ? role.profile.jobSeconds : 0),
    enterGuest: () => {
      if (sending.current) return;
      lookup.current = null;
      reset();
      flow.chooseGuest();
    },
    back: () => {
      setFailure(undefined);
      setEditingRole(false);
    },
    cancel: () => {
      if (sending.current) return;
      lookup.current = null;
      if (confirming) setConfirming(null);
      else flow.cancel();
    },
    submit: (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      void (confirming === 'discord' ? openDiscord() : submit());
    },
    fields: {
      accountName: {
        ...accountField,
        onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
          void accountField.onChange(event);
          lookup.current = null;
          if (errors.pin?.type === 'server') clearErrors('pin');
          setFailure(undefined);
        },
        onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
          void accountField.onBlur(event);
          if (!registering) return;
          const accountName = loginAccount(getValues('account_name'));
          if (accountName && ready && !sending.current && !errors.account_name)
            void checkAccount(accountName);
        },
      },
      pin: register('pin', {
        validate: (pin) => isPin(pin) || ERROR_MESSAGES.IDENTITY_PIN_INVALID,
      }),
    },
    accountError: errors.account_name?.message,
    pinError:
      throttled && seconds ? ERROR_MESSAGES.IDENTITY_TOO_MANY_ATTEMPTS : errors.pin?.message,
  };
}
