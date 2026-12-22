import { type SyntheticEvent, useRef } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { useCreateGuest, useGuestWriteState, useReadMeState } from '../queries';
import { useProfileFields } from './use-profile-fields';
import type { useIdentityFlow } from './use-identity-flow';
import { useRetrySeconds } from './use-retry-seconds';

type Profile = components['schemas']['IdentityCreateGuestRequest'];
type Created = components['schemas']['IdentityGuestSessionResponse'];

export function useGuestForm({
  me,
  beginGuest,
  step,
}: Pick<ReturnType<typeof useIdentityFlow>, 'me' | 'beginGuest' | 'step'>) {
  const profileFields = useProfileFields(step === 'guest');
  const guest = useCreateGuest();
  const readMeState = useReadMeState();
  const online = useOnline();
  const sending = useRef(false);
  const { retryAt, pending } = useGuestWriteState();
  const submitSeconds = useRetrySeconds(retryAt);
  const anonymous = me.isSuccess && me.fetchStatus === 'idle' && me.data === null;
  const canSubmit =
    anonymous && online && profileFields.valid && !pending && !guest.isSuccess && !submitSeconds;
  async function send(profile: Profile) {
    const { data, ready } = readMeState();
    if (!canSubmit || sending.current || !ready || data !== null) return;
    const finish = beginGuest();
    if (!finish) return;
    sending.current = true;
    let created: Created;
    try {
      created = await guest.mutateAsync(profile);
    } catch (error) {
      finish();
      sending.current = false;
      if (error instanceof ApiError) {
        for (const { field, message } of error.errors) {
          if (field === 'name' || field === 'level' || field === 'job_class_id') {
            profileFields.setError(field, {
              type: 'server',
              message: message ?? errorMessage(error),
            });
          }
        }
      }
      return;
    }
    finish(created);
  }
  const submit = (event: SyntheticEvent<HTMLFormElement>) =>
    profileFields.handleSubmit(send)(event);
  return {
    ...profileFields,
    submit,
    submitting: pending,
    canSubmit,
    submitError: guest.error ? errorMessage(guest.error) : undefined,
    retrySeconds: Math.max(profileFields.jobSeconds, submitSeconds),
  };
}
