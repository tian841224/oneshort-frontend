import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { guestCopy as copy, identityCopy } from '../copy';
import { useGuestForm } from '../hooks/use-guest-form';
import type { useIdentityFlow } from '../hooks/use-identity-flow';

const control =
  'min-h-11 w-full rounded-md bg-canvas px-3 text-base text-title aria-invalid:ring-1 aria-invalid:ring-danger lg:text-md';

function hint(id: string, message: string | undefined) {
  return {
    id,
    'aria-invalid': Boolean(message),
    'aria-describedby': message ? id + '-error' : undefined,
  };
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm leading-5">
        {label}
      </label>
      {children}
      {error && (
        <p id={id + '-error'} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function GuestDialog({
  flow,
  children,
}: {
  flow: ReturnType<typeof useIdentityFlow>;
  children: ReactNode;
}) {
  const id = useId();
  const online = useOnline();
  const form = useGuestForm(flow);
  const { name, job_class_id: job, level } = form.errors;
  return (
    <ResponsiveDialog
      open
      mode="compact"
      onClose={flow.cancel}
      title={copy.title}
      footer={
        <>
          <Button variant="secondary" onClick={flow.cancel}>
            {identityCopy.cancel}
          </Button>
          <Button type="submit" form={id} disabled={!form.canSubmit}>
            {form.submitting ? copy.sending : copy.title}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="grid gap-5.5 font-bold lg:font-normal"
        autoComplete="off"
        noValidate
        onSubmit={(event) => {
          void form.submit(event);
        }}
      >
        <Field id={id + '-name'} label={copy.name} error={name?.message}>
          <input
            className={control}
            required
            {...form.fields.name}
            {...hint(id + '-name', name?.message)}
            readOnly={form.submitting}
          />
        </Field>
        <Field id={id + '-job'} label={copy.job} error={job?.message}>
          <div className="relative">
            <select
              className={control + ' appearance-none pr-9 disabled:text-muted'}
              required
              {...form.fields.job_class_id}
              {...hint(id + '-job', job?.message)}
              aria-busy={form.loadingJobs}
              disabled={!form.jobs?.length || form.submitting}
            >
              <option value="">{form.loadingJobs ? copy.loading : copy.invalidJob}</option>
              {form.jobs?.map(({ id: jobId, name: jobName }) => (
                <option key={jobId} value={jobId}>
                  {jobName}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
              aria-hidden="true"
              size={16}
            />
          </div>
          {form.jobError && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p role="alert" className="text-sm text-danger">
                {form.jobError}
              </p>
              <Button variant="secondary" onClick={form.retryJobs} disabled={!form.canRetryJobs}>
                {copy.retryJobs}
              </Button>
            </div>
          )}
        </Field>
        <Field id={id + '-level'} label={copy.level} error={level?.message}>
          <input
            type="number"
            inputMode="numeric"
            className={control}
            required
            {...form.fields.level}
            {...hint(id + '-level', level?.message)}
            readOnly={form.submitting}
          />
        </Field>
        {form.submitError && (
          <p role="alert" className="text-sm text-danger">
            {form.submitError}
          </p>
        )}
        {form.retrySeconds > 0 && (
          <p role="status" className="text-sm text-notice">
            {copy.retryIn(form.retrySeconds)}
          </p>
        )}
        {!online ? <p role="status">{copy.offline}</p> : children}
      </form>
    </ResponsiveDialog>
  );
}
