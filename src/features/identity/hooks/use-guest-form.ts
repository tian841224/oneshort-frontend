import { type SyntheticEvent, useRef } from 'react';
import { useForm } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { useJobClasses } from '../../catalog';
import { guestCopy } from '../copy';
import { retryDeadline, useCreateGuest, useGuestWriteState, useReadMeState } from '../queries';
import { isGuestJob, isGuestLevel, isGuestName } from '../rules';
import type { useIdentityFlow } from './use-identity-flow';
import { useRetrySeconds } from './use-retry-seconds';

type Profile = components['schemas']['IdentityCreateGuestRequest'];
type Created = components['schemas']['IdentityGuestSessionResponse'];

export function useGuestForm({
  me,
  beginGuest,
}: Pick<ReturnType<typeof useIdentityFlow>, 'me' | 'beginGuest'>) {
  const jobs = useJobClasses();
  const guest = useCreateGuest();
  const readMeState = useReadMeState();
  const online = useOnline();
  const sending = useRef(false);
  const { retryAt, pending } = useGuestWriteState();
  const jobSeconds = useRetrySeconds(retryDeadline(jobs.error, jobs.errorUpdatedAt));
  const submitSeconds = useRetrySeconds(retryAt);
  const empty = jobs.isSuccess && jobs.data.length === 0;
  const canRetryJobs = online && !jobs.isFetching && (jobs.isError || empty) && !jobSeconds;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isValid },
  } = useForm<Profile>({ mode: 'onChange' });
  const anonymous = me.isSuccess && me.fetchStatus === 'idle' && me.data === null;
  const canSubmit =
    anonymous &&
    online &&
    jobs.isSuccess &&
    !empty &&
    isValid &&
    !pending &&
    !guest.isSuccess &&
    !submitSeconds;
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
            setError(field, { type: 'server', message: message ?? errorMessage(error) });
          }
        }
      }
      return;
    }
    finish(created);
  }
  const submit = (event: SyntheticEvent<HTMLFormElement>) => handleSubmit(send)(event);
  return {
    fields: {
      name: register('name', { validate: (name) => isGuestName(name) || guestCopy.invalidName }),
      job_class_id: register('job_class_id', {
        valueAsNumber: true,
        validate: (id) => isGuestJob(id, jobs.data ?? []) || guestCopy.invalidJob,
      }),
      level: register('level', {
        valueAsNumber: true,
        validate: (level) => isGuestLevel(level) || guestCopy.invalidLevel,
      }),
    },
    errors,
    submit,
    jobs: jobs.data,
    loadingJobs: jobs.isPending,
    submitting: pending,
    canSubmit,
    jobError: jobs.error ? errorMessage(jobs.error) : empty ? guestCopy.noJobs : undefined,
    submitError: guest.error ? errorMessage(guest.error) : undefined,
    retrySeconds: Math.max(jobSeconds, submitSeconds),
    canRetryJobs,
    retryJobs: () => {
      if (canRetryJobs) void jobs.refetch();
    },
  };
}
