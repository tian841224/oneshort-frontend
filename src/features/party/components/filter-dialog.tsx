import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { components } from '../../../contract/openapi.gen';
import { errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { control as inputStyle, Field, FieldError, hint } from '../../../shared/ui/field';
import { useJobClasses, useMaps, useRaidTargets } from '../../catalog';
import { useMe } from '../../identity';
import { filterCopy as copy, lobbyCopy, partyTypes } from '../copy';
import { hasConditions, isLevelText, isTarget, type LobbyFilters, lobbyFilters } from '../rules';

type PartyType = components['schemas']['PartyType'];

interface Fields {
  type: PartyType | '';
  target: string;
  job: string;
  level: string;
  now: boolean;
  recruiting: boolean;
}

function useTargets(type: Fields['type']) {
  const raids = useRaidTargets();
  const maps = useMaps(type === 'TRAINING').data?.map(({ name }) => name) ?? [];
  function targetsOf(selected: Fields['type']) {
    if (selected === 'TRAINING') return maps;
    const matched = raids.data?.filter(({ kind }) => !selected || kind === selected);
    return matched?.map(({ name }) => name) ?? [];
  }
  return {
    suggestions: targetsOf(type),
    /** 目標是主檔中的項目，但不屬於這個類型。 */
    mismatched: (target: string, selected: Fields['type']) =>
      selected !== '' &&
      [...targetsOf(''), ...maps].includes(target) &&
      !targetsOf(selected).includes(target),
  };
}

export function FilterDialog({
  filters,
  onApply,
  onClose,
}: {
  filters: LobbyFilters;
  onApply: (filters: LobbyFilters) => void;
  onClose: () => void;
}) {
  const id = useId();
  const me = useMe();
  const jobs = useJobClasses();
  const jobSeconds = useRetrySeconds(retryDeadline(jobs.error, jobs.errorUpdatedAt));
  const character = hasConditions(filters) ? undefined : me.data?.character;
  const { control, register, handleSubmit, getValues, setValue, formState } = useForm<Fields>({
    mode: 'onChange',
    defaultValues: {
      type: filters.type ?? '',
      target: filters.target ?? '',
      job: String(filters.job_class_id ?? character?.job_class_id ?? ''),
      level: String(filters.level ?? character?.level ?? ''),
      now: filters.time_scope === 'now',
      recruiting: filters.status === 'RECRUITING',
    },
  });
  const { errors } = formState;
  const type = useWatch({ control, name: 'type' });
  const targets = useTargets(type);

  function apply({ now, recruiting, ...fields }: Fields) {
    onApply(
      lobbyFilters({
        type: fields.type || undefined,
        target: fields.target.trim() || undefined,
        job_class_id: fields.job ? Number(fields.job) : undefined,
        level: fields.level.trim() ? Number(fields.level) : undefined,
        time_scope: now ? 'now' : undefined,
        status: recruiting ? 'RECRUITING' : undefined,
      }),
    );
  }

  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={lobbyCopy.filterRooms}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button
            type="submit"
            form={id}
            className="flex-1"
            disabled={Boolean(errors.level ?? errors.target)}
          >
            {copy.apply}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="grid gap-4"
        noValidate
        autoComplete="off"
        onSubmit={(event) => {
          void handleSubmit(apply)(event);
        }}
      >
        <Field id={id + '-type'} label={lobbyCopy.types} error={undefined}>
          <Select>
            <select
              id={id + '-type'}
              className={selectStyle}
              {...register('type', {
                onChange: () => {
                  // 只清掉屬於其他類型的目標，自行輸入的名稱保留。
                  const target = getValues('target').trim();
                  if (targets.mismatched(target, getValues('type'))) {
                    setValue('target', '', { shouldValidate: true });
                  }
                },
              })}
            >
              <option value="">{lobbyCopy.allTypes}</option>
              {Object.entries(partyTypes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Select>
        </Field>
        <Field id={id + '-target'} label={copy.target} error={errors.target?.message}>
          <input
            className={inputStyle}
            list={id + '-targets'}
            placeholder={copy.any}
            {...register('target', {
              validate: (target) => isTarget(target) || copy.invalidTarget,
            })}
            {...hint(id + '-target', errors.target?.message)}
          />
          <datalist id={id + '-targets'}>
            {targets.suggestions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-2 gap-x-3">
          <Field id={id + '-job'} label={copy.job} error={undefined}>
            <Select>
              <select
                key={jobs.data ? 'ready' : 'loading'}
                id={id + '-job'}
                className={selectStyle}
                aria-busy={jobs.isPending}
                disabled={!jobs.data}
                {...register('job')}
              >
                <option value="">{jobs.isPending ? copy.loadingJobs : copy.any}</option>
                {jobs.data?.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.name}
                  </option>
                ))}
              </select>
            </Select>
          </Field>
          <Field id={id + '-level'} label={copy.level} error={undefined}>
            <input
              inputMode="numeric"
              className={inputStyle}
              placeholder={copy.any}
              {...register('level', {
                validate: (level) =>
                  !level.trim() || isLevelText(level.trim()) || copy.invalidLevel,
              })}
              {...hint(id + '-level', errors.level?.message)}
            />
          </Field>
          {errors.level && <FieldError id={id + '-level'}>{errors.level.message}</FieldError>}
        </div>
        {jobs.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-sm text-danger">
              {errorMessage(jobs.error)}
            </p>
            <Button
              variant="secondary"
              disabled={jobs.isFetching || jobSeconds > 0}
              onClick={() => void jobs.refetch()}
            >
              {jobSeconds ? commonCopy.retryIn(jobSeconds) : lobbyCopy.reload}
            </Button>
          </div>
        )}
        <div>
          <label className={checkStyle}>
            <input type="checkbox" className="size-4.5 accent-primary" {...register('now')} />
            {copy.onlyNow}
          </label>
          <label className={checkStyle}>
            <input
              type="checkbox"
              className="size-4.5 accent-primary"
              {...register('recruiting')}
            />
            {copy.onlyRecruiting}
          </label>
        </div>
      </form>
    </ResponsiveDialog>
  );
}

const selectStyle = inputStyle + ' appearance-none pr-9 disabled:text-muted';
const checkStyle = 'flex min-h-11 items-center gap-2.25 text-sm';

function Select({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
        aria-hidden="true"
        size={16}
      />
    </div>
  );
}
