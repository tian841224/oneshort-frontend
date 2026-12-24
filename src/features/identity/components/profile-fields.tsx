import { ChevronDown } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from '../../../shared/ui/button';
import { guestCopy as copy, quickCopy } from '../copy';
import type { useMemberFields, usePlayerCode } from '../hooks/use-member-fields';
import type { useProfileFields } from '../hooks/use-profile-fields';

const fieldStyle =
  'min-h-11 w-full rounded-md border border-divider bg-nav px-2.75 text-title placeholder:text-md placeholder:text-muted aria-invalid:border-danger max-lg:focus:text-base';
export const control = fieldStyle + ' text-md';

export function hint(id: string, message: string | undefined, description?: string) {
  return {
    id,
    'aria-invalid': Boolean(message),
    'aria-describedby':
      [description, message && id + '-error'].filter(Boolean).join(' ') || undefined,
  };
}

export function Field({
  id,
  label,
  hintText,
  error,
  children,
}: {
  id: string;
  label: string;
  hintText?: string | undefined;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-1 leading-5">
        <label htmlFor={id} className="min-w-18 text-sm leading-5 font-bold">
          {label}
        </label>
        {hintText && (
          <span id={id + '-hint'} className="ml-auto text-xs leading-5 font-normal text-muted">
            {hintText}
          </span>
        )}
      </div>
      {children}
      {error && (
        <p
          id={id + '-error'}
          role="alert"
          className="mt-1.25 pb-0.75 text-sm leading-5.5 text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function AccountField({
  id,
  field,
  error,
  hinted,
  readOnly,
}: {
  id: string;
  field: ComponentProps<'input'>;
  error: string | undefined;
  hinted: boolean;
  readOnly: boolean;
}) {
  return (
    <Field
      id={id}
      label={quickCopy.account}
      error={error}
      hintText={hinted ? quickCopy.accountHint : undefined}
    >
      <input
        className={control}
        required
        {...field}
        {...hint(id, error, hinted ? id + '-hint' : undefined)}
        placeholder={quickCopy.accountPlaceholder}
        autoComplete="username"
        autoCapitalize="characters"
        spellCheck={false}
        readOnly={readOnly}
      />
    </Field>
  );
}

/** creating 表示正在設定新的 PIN，顯示格式說明，密碼管理工具也不會填入目前的 PIN。 */
export function PinField({
  id,
  label = quickCopy.pin,
  placeholder = quickCopy.pinPlaceholder,
  field,
  error,
  creating,
  readOnly,
}: {
  id: string;
  label?: string;
  placeholder?: string;
  field: ComponentProps<'input'>;
  error: string | undefined;
  creating: boolean;
  readOnly: boolean;
}) {
  return (
    <Field id={id} label={label} error={error} hintText={creating ? quickCopy.pinHint : undefined}>
      <input
        type="password"
        inputMode="numeric"
        className={fieldStyle + ' text-lg'}
        required
        {...field}
        {...hint(id, error, creating ? id + '-hint' : undefined)}
        placeholder={placeholder}
        autoComplete={creating ? 'new-password' : 'current-password'}
        readOnly={readOnly}
      />
    </Field>
  );
}

export function ProfileFields({
  id,
  form,
  submitting,
  children,
}: {
  id: string;
  form: ReturnType<typeof useProfileFields>;
  submitting: boolean;
  children?: ReactNode;
}) {
  const { name, job_class_id: job, level } = form.errors;
  return (
    <>
      <Field id={id + '-name'} label={copy.name} error={name?.message}>
        <input
          className={control}
          required
          {...form.fields.name}
          {...hint(id + '-name', name?.message)}
          readOnly={submitting}
        />
      </Field>
      {children}
      <div className={children ? 'grid grid-cols-2 gap-3' : 'contents'}>
        <Field id={id + '-job'} label={copy.job} error={job?.message}>
          <div className="relative">
            <select
              key={form.jobs?.length ? 'ready' : 'loading'}
              className={control + ' appearance-none pr-9 disabled:text-muted'}
              required
              {...form.fields.job_class_id}
              {...hint(id + '-job', job?.message)}
              aria-busy={form.loadingJobs}
              disabled={!form.jobs?.length || submitting}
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
            readOnly={submitting}
          />
        </Field>
      </div>
    </>
  );
}

export function PlayerCodeField({
  id,
  code,
  submitting,
}: {
  id: string;
  code: ReturnType<typeof usePlayerCode>;
  submitting: boolean;
}) {
  return (
    <Field
      id={id + '-player'}
      label={quickCopy.player}
      error={code.error}
      hintText={quickCopy.playerHint}
    >
      <input
        className={control}
        required
        {...code.player}
        {...hint(id + '-player', code.error, id + '-player-hint')}
        placeholder={quickCopy.playerPlaceholder}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        readOnly={submitting}
      />
    </Field>
  );
}

export function MemberFields({
  id,
  form,
  submitting,
}: {
  id: string;
  form: ReturnType<typeof useMemberFields>;
  submitting: boolean;
}) {
  return (
    <div className="grid gap-4 pb-1">
      <ProfileFields id={id} form={form.profile} submitting={submitting}>
        <PlayerCodeField id={id} code={form.code} submitting={submitting} />
      </ProfileFields>
    </div>
  );
}
