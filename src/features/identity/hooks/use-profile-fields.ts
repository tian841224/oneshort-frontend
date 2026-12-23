import { useForm, useWatch } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { ApiError, errorMessage } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { useJobClasses } from '../../catalog';
import { guestCopy } from '../copy';
import { retryDeadline } from '../queries';
import { isGuestJob, isGuestLevel, isGuestName } from '../rules';
import { useRetrySeconds } from './use-retry-seconds';

type Profile = components['schemas']['IdentityCreateGuestRequest'];

export function useProfileFields(enabled = true, initial?: Profile | null) {
  const online = useOnline();
  const jobs = useJobClasses(enabled);
  const jobSeconds = useRetrySeconds(retryDeadline(jobs.error, jobs.errorUpdatedAt));
  const empty = jobs.isSuccess && jobs.data.length === 0;
  const canRetryJobs = online && !jobs.isFetching && (jobs.isError || empty) && !jobSeconds;
  const {
    control,
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isValid },
  } = useForm<Profile>({
    mode: 'onChange',
    defaultValues: initial
      ? {
          name: initial.name,
          job_class_id: initial.job_class_id,
          level: initial.level,
        }
      : { name: '' },
  });
  const selected = useWatch({ control, name: 'job_class_id' });
  return {
    valid:
      jobs.isSuccess && isValid && isGuestJob(selected, jobs.data) && !Object.keys(errors).length,
    getValues,
    handleSubmit,
    /** 把後端指出的欄位錯誤標在表單上，回傳是否有標到欄位。 */
    report(error: unknown) {
      if (!(error instanceof ApiError)) return false;
      let matched = false;
      for (const { field, message } of error.errors) {
        if (field === 'name' || field === 'level' || field === 'job_class_id') {
          setError(field, { type: 'server', message: message ?? errorMessage(error) });
          matched = true;
        }
      }
      return matched;
    },
    jobSeconds,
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
    jobs: jobs.data,
    loadingJobs: jobs.isPending,
    jobError: jobs.error ? errorMessage(jobs.error) : empty ? guestCopy.noJobs : undefined,
    canRetryJobs,
    retryJobs: () => {
      if (canRetryJobs) void jobs.refetch();
    },
  };
}
