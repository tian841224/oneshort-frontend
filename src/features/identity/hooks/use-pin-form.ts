import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage, useRetrySeconds } from '../../../shared/api';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { pinCopy } from '../copy';
import { isUncertain, useUpdatePin } from '../queries';
import { isPin, loginAccount } from '../rules';

interface Values {
  account_name: string;
  current_pin: string;
  pin: string;
}

function errorField(error: ApiError): keyof Values | undefined {
  switch (error.code) {
    case 'IDENTITY_ACCOUNT_NAME_INVALID':
    case 'IDENTITY_ACCOUNT_NAME_TAKEN':
      return 'account_name';
    case 'IDENTITY_INVALID_CREDENTIALS':
      return 'current_pin';
    case 'IDENTITY_PIN_INVALID':
      return error.errors.some(({ field }) => field === 'current_pin') ? 'current_pin' : 'pin';
  }
}

/** changing 為 true 時變更既有的 PIN，否則第一次設定登入帳號和 PIN。 */
export function usePinForm(
  {
    account,
    changing,
    onDone,
    onUncertain,
  }: {
    account: components['schemas']['IdentityMeResponse']['account'];
    changing: boolean;
    onDone: () => void;
    /** 沒收到變更結果。所有登入可能都已失效，新的 PIN 也可能已生效。 */
    onUncertain: () => void;
  },
  onNotSent: () => void,
) {
  const { retryAt, change, setUp } = useUpdatePin(account.id);
  const seconds = useRetrySeconds(retryAt);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [throttled, setThrottled] = useState(false);
  const sending = useRef(false);
  const {
    control,
    register,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Values>({
    mode: 'onChange',
    defaultValues: { account_name: '', current_pin: '', pin: '' },
  });
  const values = useWatch({ control });
  const validPin = (pin: string) => isPin(pin) || ERROR_MESSAGES.IDENTITY_PIN_INVALID;

  function report(error: unknown) {
    const field = error instanceof ApiError ? errorField(error) : undefined;
    if (error instanceof ApiError && error.code === 'IDENTITY_TOO_MANY_ATTEMPTS')
      setThrottled(true);
    // 第一次設定時沒有這個欄位，後端要求目前的 PIN 代表先前已設定過。
    else if (field === 'current_pin' && !changing) setFailure(pinCopy.alreadySet);
    else if (field)
      setError(field, {
        type: 'server',
        message: field === 'current_pin' ? pinCopy.currentInvalid : errorMessage(error),
      });
    else setFailure(errorMessage(error));
  }

  async function submit() {
    if (sending.current) return;
    const { current_pin, pin, account_name } = getValues();
    const accountName = loginAccount(account_name);
    if (!changing && !accountName) return;
    sending.current = true;
    setPending(true);
    setFailure(undefined);
    setThrottled(false);
    try {
      if (accountName && !changing) await setUp(accountName, pin);
      else await change(current_pin, pin);
      onDone();
    } catch (error) {
      if (changing && isUncertain(error)) onUncertain();
      else {
        if (error instanceof ApiError && error.status === 0) onNotSent();
        report(error);
      }
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return {
    pending,
    failure,
    seconds,
    ready:
      !Object.keys(errors).length &&
      isPin(values.pin ?? '') &&
      (changing
        ? isPin(values.current_pin ?? '')
        : Boolean(loginAccount(values.account_name ?? ''))),
    submit: () => {
      void submit();
    },
    fields: {
      account_name: register('account_name', {
        validate: (raw) =>
          changing || Boolean(loginAccount(raw)) || ERROR_MESSAGES.IDENTITY_ACCOUNT_NAME_INVALID,
      }),
      current_pin: register('current_pin', { validate: (pin) => !changing || validPin(pin) }),
      pin: register('pin', { validate: validPin }),
    },
    errors: {
      account_name: errors.account_name?.message,
      current_pin:
        throttled && seconds
          ? ERROR_MESSAGES.IDENTITY_TOO_MANY_ATTEMPTS
          : errors.current_pin?.message,
      pin: errors.pin?.message,
    },
  };
}
