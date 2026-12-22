import { useForm, useWatch } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage } from '../../../shared/api';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { playerCode } from '../rules';
import { useProfileFields } from './use-profile-fields';

type Character = components['schemas']['IdentityCreateCharacterRequest'];

export function useMemberFields(
  enabled: boolean,
  initial?: Pick<
    NonNullable<components['schemas']['IdentityMeResponse']['character']>,
    'name' | 'level' | 'job_class_id' | 'player_code'
  > | null,
) {
  const profile = useProfileFields(enabled, initial);
  const {
    control,
    register,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Pick<Character, 'player_code'>>({
    mode: 'onChange',
    defaultValues: { player_code: initial?.player_code ?? '' },
  });
  const code = useWatch({ control, name: 'player_code' });
  return {
    profile,
    player: register('player_code', {
      validate: (raw) => Boolean(playerCode(raw)) || ERROR_MESSAGES.IDENTITY_PLAYER_CODE_INVALID,
    }),
    error: errors.player_code?.message,
    valid: profile.valid && !errors.player_code && Boolean(playerCode(code)),
    read(): Character | undefined {
      const normalized = playerCode(getValues('player_code'));
      if (normalized && profile.valid && !errors.player_code)
        return { ...profile.getValues(), player_code: normalized };
    },
    report(error: unknown) {
      if (!(error instanceof ApiError)) return false;
      if (
        error.code === 'IDENTITY_PLAYER_CODE_INVALID' ||
        error.code === 'IDENTITY_PLAYER_CODE_TAKEN'
      ) {
        setError('player_code', { type: 'server', message: errorMessage(error) });
        return true;
      }
      let matched = false;
      for (const { field, message } of error.errors) {
        const issue = { type: 'server', message: message ?? errorMessage(error) };
        if (field === 'name' || field === 'level' || field === 'job_class_id') {
          profile.setError(field, issue);
          matched = true;
        } else if (field === 'player_code') {
          setError(field, issue);
          matched = true;
        }
      }
      return matched;
    },
  };
}
