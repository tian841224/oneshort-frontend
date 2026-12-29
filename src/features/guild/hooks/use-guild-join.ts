import { useLayoutEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ApiError, errorMessage, keepsIdempotencyKey } from '../../../shared/api';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { useRealtimeEvent } from '../../../shared/realtime';
import type { GuildDetail, JoinMode } from '../api';
import { formCopy as copy } from '../form-copy';
import { useGuildLimits, useGuildOperation } from '../queries';
import { isGuildPassword } from '../rules';

export function useGuildJoin(
  guild: GuildDetail,
  accountId: string,
  disabled: boolean,
  suspended: boolean,
) {
  const mode = guild.join_mode;
  const send = useGuildOperation(guild.id, suspended ? null : accountId);
  const seconds = useGuildLimits();
  const [waitingFor, setWaitingFor] = useState<JoinMode>();
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const latestReview = useRef<string | null>(null);
  const priorReview = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [settingsChanged, setSettingsChanged] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [verify, setVerify] = useState(false);
  const [passwordId, changePassword] = useState('');
  const {
    register,
    control,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    defaultValues: { password: '' },
    mode: 'onChange',
  });
  const password = useWatch({ control, name: 'password', defaultValue: '' });
  const protectedGuild = mode === 'PASSWORD';
  const valid = !protectedGuild || (isGuildPassword(password, false) && !errors.password);
  const blocked = suspended || disabled || pending || !!seconds;
  const waiting = waitingFor === mode;
  const currentMode = useRef(mode);
  useLayoutEffect(() => {
    if (currentMode.current !== mode) reset();
    currentMode.current = mode;
  }, [mode, reset]);
  const [previous, setPrevious] = useState(mode);
  if (mode !== previous) {
    setPrevious(mode);
    if (waitingFor) setWaitingFor('APPROVAL');
    setOpen(false);
    setFailure(undefined);
    setVerify(false);
  }

  useRealtimeEvent('guild.join_request.reviewed', ({ room, data }) => {
    if (room !== 'account:' + accountId || data.guild_id !== guild.id) return;
    if (data.request_id === latestReview.current) return;
    latestReview.current = data.request_id;
    setWaitingFor(undefined);
  });

  function close() {
    reset();
    setOpen(false);
    setSettingsChanged(false);
    setFailure(undefined);
    setVerify(false);
  }

  async function submit() {
    if (sending.current || blocked || !valid || waiting) return;
    sending.current = true;
    if (!verify) priorReview.current = latestReview.current;
    setPending(true);
    setSettingsChanged(false);
    setFailure(undefined);
    try {
      const body = protectedGuild ? { password } : {};
      const result = await send(
        { kind: 'join', body },
        protectedGuild ? passwordId : mode,
        () => currentMode.current === mode && navigator.onLine,
      );
      if (result === 'PENDING' && priorReview.current === latestReview.current) {
        setWaitingFor(currentMode.current === mode ? mode : 'APPROVAL');
      } else {
        setWaitingFor(undefined);
      }
      close();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === 'GUILD_JOIN_SETTINGS_CHANGED' ||
          (!protectedGuild && error.code === 'GUILD_PASSWORD_REQUIRED'))
      ) {
        setSettingsChanged(true);
        setVerify(false);
        return;
      }
      if (currentMode.current !== mode) return;
      if (error instanceof ApiError) {
        if (error.status === 0) {
          setFailure(errorMessage(error));
          return;
        }
        if (error.code === 'ACCESS_SESSION_REQUIRED' || error.code === 'ACCESS_MEMBER_REQUIRED') {
          close();
          return;
        }
        const field = error.errors.find(({ field }) => field === 'password');
        if (
          protectedGuild &&
          (field ||
            error.code === 'GUILD_PASSWORD_INCORRECT' ||
            error.code === 'GUILD_PASSWORD_REQUIRED')
        ) {
          setVerify(false);
          setError('password', {
            type: 'server',
            message: field?.message?.trim() ? field.message : errorMessage(error),
          });
          return;
        }
      }
      const limited = error instanceof ApiError && error.status === 429;
      const unknown = keepsIdempotencyKey(error) && (!limited || verify);
      setVerify(unknown);
      setFailure(unknown && !limited ? copy.unknown : errorMessage(error));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return {
    waiting,
    pending,
    blocked,
    open,
    seconds,
    verify,
    failure: settingsChanged ? ERROR_MESSAGES.GUILD_JOIN_SETTINGS_CHANGED : failure,
    ready: !disabled && valid,
    passwordError: errors.password?.message,
    field: register('password', {
      onChange: () => {
        changePassword(crypto.randomUUID());
      },
      validate: (value) =>
        isGuildPassword(value, false) || (value ? copy.passwordTooLong : copy.passwordRequired),
    }),
    start: () => {
      if (protectedGuild) {
        setSettingsChanged(false);
        setOpen(true);
      } else void submit();
    },
    submit: () => void submit(),
    close,
  };
}
