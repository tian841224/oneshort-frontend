import { useForm, useWatch } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage } from '../../../shared/api';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { playerCode } from '../rules';
import { useProfileFields } from './use-profile-fields';

type Character = components['schemas']['IdentityCreateCharacterRequest'];

export function usePlayerCode(initial?: string | null) {
  const {
    control,
    register,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Pick<Character, 'player_code'>>({
    mode: 'onChange',
    defaultValues: { player_code: initial ?? '' },
  });
  const code = useWatch({ control, name: 'player_code' });
  return {
    player: register('player_code', {
      validate: (raw) => Boolean(playerCode(raw)) || ERROR_MESSAGES.IDENTITY_PLAYER_CODE_INVALID,
    }),
    error: errors.player_code?.message,
    valid: !errors.player_code && Boolean(playerCode(code)),
    read: () => (errors.player_code ? null : playerCode(getValues('player_code'))),
    /** 把後端指出的代碼錯誤標在欄位上，回傳是否有標到。 */
    report(error: unknown) {
      if (!(error instanceof ApiError)) return false;
      const field = error.errors.find((item) => item.field === 'player_code');
      const rejected =
        error.code === 'IDENTITY_PLAYER_CODE_INVALID' ||
        error.code === 'IDENTITY_PLAYER_CODE_TAKEN';
      if (!field && !rejected) return false;
      const message = (rejected ? undefined : field?.message) ?? errorMessage(error);
      setError('player_code', { type: 'server', message });
      return true;
    },
  };
}

export function useMemberFields(
  enabled: boolean,
  initial?: Pick<
    NonNullable<components['schemas']['IdentityMeResponse']['character']>,
    'name' | 'level' | 'job_class_id' | 'player_code'
  > | null,
) {
  const profile = useProfileFields(enabled, initial);
  const code = usePlayerCode(initial?.player_code);
  return {
    profile,
    code,
    valid: profile.valid && code.valid,
    read(): Character | undefined {
      const normalized = code.read();
      if (normalized && profile.valid) return { ...profile.getValues(), player_code: normalized };
    },
    report(error: unknown) {
      const marked = code.report(error);
      return profile.report(error) || marked;
    },
  };
}
