import { X } from 'lucide-react';
import { useId, useState } from 'react';
import { control, Field, FieldError, hint } from '../../../shared/ui/field';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { catalogName, useJobClasses } from '../../catalog';
import { entryCopy, filterCopy } from '../copy';
import { editCopy, formCopy, seatCopy as copy } from '../page-copy';
import type { Condition } from '../draft';
import { isLevelRange, isLevelText, isNote } from '../rules';
import { CatalogError } from './catalog-error';
import { Select, selectStyle } from '../../../shared/ui/select';

/** 空白代表不限。格式不符時為 undefined。 */
function parseLevel(text: string) {
  const level = text.trim();
  if (!level) return null;
  return isLevelText(level) ? Number(level) : undefined;
}

/**
 * 設定空位的條件。seats 是批次設定時可選的席位，預設全選；只設定一席時不提供。
 * 內容直接送到後端時，才需要 error、pending、locked 與 seconds。
 */
export function ConditionDialog({
  title,
  submit,
  initial,
  seats = [],
  quick = false,
  taken,
  error,
  pending = false,
  locked = pending,
  seconds = 0,
  onSave,
  onCancel,
}: {
  title: string;
  submit: string;
  initial: Condition;
  seats?: number[];
  /** 快速隊伍的空位不限職業與等級，只能設定備註。 */
  quick?: boolean;
  /** 空位剛有人加入的說明。內容不能再儲存，只能回去查看名單。 */
  taken?: string | undefined;
  error?: string | undefined;
  pending?: boolean;
  /** 內容不能修改，但仍能重送。 */
  locked?: boolean;
  seconds?: number;
  onSave: (condition: Condition, seats: number[]) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const jobs = useJobClasses();
  const [chosen, choose] = useState(seats);
  const [jobIds, setJobIds] = useState(initial.job_class_ids);
  const [minText, setMin] = useState(String(initial.min_level ?? ''));
  const [maxText, setMax] = useState(String(initial.max_level ?? ''));
  const [note, setNote] = useState(initial.note);

  const min = parseLevel(minText);
  const max = parseLevel(maxText);
  const reversed = min !== undefined && max !== undefined && !isLevelRange(min, max);
  const levelError =
    min === undefined || max === undefined
      ? filterCopy.invalidLevel
      : reversed
        ? copy.invalidRange
        : undefined;
  const noteError = isNote(note) ? undefined : formCopy.noteTooLong;

  function save() {
    if (min === undefined || max === undefined) return;
    onSave({ job_class_ids: jobIds, min_level: min, max_level: max, note }, chosen);
  }
  function level(name: 'min' | 'max', text: string, wrong: boolean, change: typeof setMin) {
    const field = `${id}-${name}`;
    return (
      <Field id={field} label={copy[name]} error={undefined}>
        <input
          id={field}
          inputMode="numeric"
          className={control}
          placeholder={filterCopy.any}
          aria-invalid={wrong}
          aria-describedby={levelError && id + '-level-error'}
          value={text}
          onChange={({ target }) => {
            change(target.value);
          }}
        />
      </Field>
    );
  }

  return (
    <FormDialog
      title={title}
      submit={taken ? editCopy.showMembers : submit}
      sending={entryCopy.sending}
      error={taken ?? error}
      ready={Boolean(taken) || (!levelError && !noteError && (!seats.length || chosen.length > 0))}
      pending={pending}
      seconds={taken ? 0 : seconds}
      onSubmit={taken ? onCancel : save}
      onCancel={onCancel}
    >
      <fieldset disabled={locked || Boolean(taken)} className="grid min-w-0 gap-3.5">
        {seats.length > 0 && (
          <div>
            <p aria-hidden="true" className="mb-1.5 text-sm leading-5 font-bold">
              {copy.applyTo}
            </p>
            <div role="group" aria-label={copy.applyTo} className="flex gap-2">
              {seats.map((order) => (
                <button
                  key={order}
                  type="button"
                  aria-pressed={chosen.includes(order)}
                  className="min-h-11 flex-1 rounded-action bg-secondary text-md font-bold aria-pressed:bg-selected aria-pressed:text-accent"
                  onClick={() => {
                    choose(seats.filter((seat) => chosen.includes(seat) !== (seat === order)));
                  }}
                >
                  {String(order).padStart(2, '0')}
                </button>
              ))}
            </div>
          </div>
        )}
        {!quick && (
          <>
            <Field id={id + '-job'} label={filterCopy.job} error={undefined}>
              <div className="flex flex-wrap items-center gap-x-1.5 rounded-md border border-divider bg-nav has-[button]:pl-1.5">
                {jobIds.map((job) => {
                  const name = jobs.data ? catalogName(jobs.data, job) : String(job);
                  return (
                    <button
                      key={job}
                      type="button"
                      aria-label={copy.removeJob(name)}
                      className="flex min-h-11 items-center"
                      onClick={() => {
                        setJobIds(jobIds.filter((other) => other !== job));
                      }}
                    >
                      <span className="flex h-8 items-center gap-2.25 rounded-md bg-selected px-2.5 text-sm font-bold text-accent">
                        {name}
                        <X size={14} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
                <div className="min-w-24 flex-1">
                  <Select>
                    <select
                      id={id + '-job'}
                      className={
                        selectStyle +
                        ' border-0 bg-transparent text-muted! ' +
                        (jobIds.length ? 'pl-0!' : '')
                      }
                      aria-busy={jobs.isPending}
                      disabled={!jobs.data}
                      value=""
                      onChange={({ target }) => {
                        setJobIds([...jobIds, Number(target.value)]);
                      }}
                    >
                      <option value="">
                        {jobs.isPending
                          ? formCopy.loading
                          : jobIds.length
                            ? copy.addJob
                            : filterCopy.any}
                      </option>
                      {jobs.data
                        ?.filter((job) => !jobIds.includes(job.id))
                        .map((job) => (
                          <option key={job.id} value={job.id}>
                            {job.name}
                          </option>
                        ))}
                    </select>
                  </Select>
                </div>
              </div>
            </Field>
            <CatalogError query={jobs} />
            <div className="grid grid-cols-2 gap-x-3">
              {level('min', minText, min === undefined || reversed, setMin)}
              {level('max', maxText, max === undefined || reversed, setMax)}
              {levelError && <FieldError id={id + '-level'}>{levelError}</FieldError>}
            </div>
          </>
        )}
        <Field id={id + '-note'} label={copy.note} error={noteError}>
          <input
            className={control}
            placeholder={formCopy.optional}
            {...hint(id + '-note', noteError)}
            value={note}
            onChange={({ target }) => {
              setNote(target.value);
            }}
          />
        </Field>
      </fieldset>
    </FormDialog>
  );
}
