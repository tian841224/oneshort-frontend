import { useId } from 'react';
import { Controller, type UseFormReturn, useWatch } from 'react-hook-form';
import { ApiError, errorMessage } from '../../../shared/api';
import { fromTaipei } from '../../../shared/time/schedule';
import { control as inputStyle, Field, hint } from '../../../shared/ui/field';
import { useMaps, useRaidTargets } from '../../catalog';
import { entryCopy, filterCopy, lobbyCopy, partyTypes } from '../copy';
import { editCopy, formCopy as copy, kindCopy, methodCopy } from '../page-copy';
import type { Basics } from '../draft';
import { MAX_SLOTS } from '../room';
import { isChannel, isNote, isPasswordTooLong, isTitle, isUpcoming } from '../rules';
import { CatalogError } from './catalog-error';
import { MapPicker } from './map-picker';
import { Select, selectStyle } from '../../../shared/ui/select';

const sizes = Array.from({ length: MAX_SLOTS }, (_, index) => MAX_SLOTS - index);

function checkTime(time: string, saved: Basics | undefined) {
  // 已經出發的隊伍沒有改時間時，仍能修改其他設定。
  if (saved?.timing === 'SCHEDULED' && time === saved.time) return true;
  const iso = fromTaipei(time);
  if (!iso) return copy.timeRequired;
  return isUpcoming(iso) || copy.timePassed;
}

/** 後端的欄位名稱對應的輸入欄位。target 依房間類型決定，另外處理。 */
const fieldNames: Partial<Record<string, keyof Basics>> = {
  title: 'title',
  type: 'type',
  scheduled_at: 'time',
  channel: 'channel',
  note: 'note',
  password: 'password',
};

/** 標示後端指出有誤的欄位。沒有可以標示的欄位時回傳 false。 */
export function markInvalid({ getValues, setError }: UseFormReturn<Basics>, error: unknown) {
  let marked = false;
  for (const { field, message } of error instanceof ApiError ? error.errors : []) {
    const target = getValues('type') === 'TRAINING' ? 'map' : 'raid';
    const name = field === 'target' ? target : fieldNames[field];
    if (!name) continue;
    setError(name, { type: 'server', message: message ?? errorMessage(error) });
    marked = true;
  }
  return marked;
}

/**
 * 建房第一步與編輯房間的欄位。訪客只能立即出發，不提供預約時間。
 * 編輯時以 saved 傳入目前的設定，targetName 是目前的挑戰目標。隊伍類型與席位數不能修改，
 * 即時隊伍也不能改成預約，都不顯示。公會隊伍只有一般隊伍，guild 時不提供隊伍類型。
 */
export function BasicsFields({
  form: { control, register, setValue, formState },
  saved,
  targetName,
  guest = false,
  guild = false,
  disabled,
  onPasswordChange,
}: {
  form: UseFormReturn<Basics>;
  saved?: Basics;
  targetName?: string;
  guest?: boolean;
  guild?: boolean;
  disabled: boolean;
  onPasswordChange: () => void;
}) {
  const id = useId();
  const { errors } = formState;
  const [kind, type, timing, method] = useWatch({
    control,
    name: ['kind', 'type', 'timing', 'method'],
  });
  const training = type === 'TRAINING';
  const raids = useRaidTargets();
  const maps = useMaps(training);
  const target = training ? errors.map : errors.raid;
  /** 主檔沒有目前的目標時，例如自訂名稱或已經停用，仍要能沿用。 */
  const kept = saved?.type === type ? saved : undefined;
  /** 原本就有密碼，留空時沿用。 */
  const locked = saved?.method === 'password';
  const hasTiming = saved ? saved.timing === 'SCHEDULED' : kind === 'STANDARD';

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3.5">
      {!saved && !guild && (
        <Toggle
          label={copy.kinds}
          options={kindCopy}
          value={kind}
          className="-mt-1.5 flex gap-1.5"
          optionStyle="px-3.5"
          onChange={(next) => {
            setValue('kind', next);
          }}
        />
      )}
      <Field id={id + '-title'} label={copy.title} error={errors.title?.message}>
        <input
          className={inputStyle}
          {...register('title', {
            validate: (title) =>
              isTitle(title) || (title.trim() ? copy.titleTooLong : copy.titleRequired),
          })}
          {...hint(id + '-title', errors.title?.message)}
        />
      </Field>
      <div className="relative grid grid-cols-2 gap-3">
        <Field id={id + '-type'} label={lobbyCopy.types} error={errors.type?.message}>
          <Select>
            <select
              className={selectStyle}
              {...register('type', {
                onChange: () => {
                  setValue('raid', '');
                  setValue('map', null);
                },
              })}
              {...hint(id + '-type', errors.type?.message)}
            >
              {Object.entries(partyTypes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Select>
        </Field>
        <Field id={id + '-target'} label={filterCopy.target} error={target?.message}>
          {training ? (
            <Controller
              control={control}
              name="map"
              rules={{ validate: (map) => map !== null || copy.targetRequired }}
              render={({ field }) => (
                <MapPicker
                  id={id + '-target'}
                  ref={field.ref}
                  maps={maps.data}
                  loading={maps.isPending}
                  value={field.value}
                  valueName={field.value === kept?.map ? targetName : undefined}
                  error={target?.message}
                  disabled={disabled}
                  onChange={field.onChange}
                />
              )}
            />
          ) : (
            <Controller
              control={control}
              name="raid"
              rules={{
                validate: (raid) => Boolean(raid) || raid === kept?.raid || copy.targetRequired,
              }}
              render={({ field }) => (
                <Select>
                  <select
                    className={selectStyle}
                    aria-busy={raids.isPending}
                    {...field}
                    disabled={disabled || !raids.data}
                    {...hint(id + '-target', target?.message)}
                  >
                    {kept?.raid !== '' && (
                      <option value="">{raids.isPending ? copy.loading : copy.chooseRaid}</option>
                    )}
                    {kept && !raids.data?.some((raid) => raid.id === kept.raid) && (
                      <option value={kept.raid}>{targetName}</option>
                    )}
                    {raids.data
                      ?.filter((raid) => raid.kind === type)
                      .map((raid) => (
                        <option key={raid.id} value={raid.id}>
                          {raid.name}
                        </option>
                      ))}
                  </select>
                </Select>
              )}
            />
          )}
        </Field>
      </div>
      <CatalogError query={training ? maps : raids} />
      <div className="grid auto-cols-fr grid-flow-col gap-3">
        {!saved && kind === 'QUICK' && (
          <Field id={id + '-size'} label={copy.size} error={undefined}>
            <Select>
              <select id={id + '-size'} className={selectStyle} {...register('size')}>
                {sizes.map((size) => (
                  <option key={size} value={size}>
                    {copy.people(size)}
                  </option>
                ))}
              </select>
            </Select>
          </Field>
        )}
        {hasTiming && (
          <Field id={id + '-timing'} label={copy.timing} error={undefined}>
            <Select>
              <select id={id + '-timing'} className={selectStyle} {...register('timing')}>
                <option value="IMMEDIATE">{copy.immediate}</option>
                {!guest && <option value="SCHEDULED">{copy.scheduled}</option>}
              </select>
            </Select>
          </Field>
        )}
        <Field id={id + '-channel'} label={copy.channel} error={errors.channel?.message}>
          <input
            inputMode="numeric"
            className={inputStyle}
            placeholder={copy.optional}
            {...register('channel', {
              validate: (channel) =>
                !channel.trim() || isChannel(channel.trim()) || copy.invalidChannel,
            })}
            {...hint(id + '-channel', errors.channel?.message)}
          />
        </Field>
      </div>
      {hasTiming && timing === 'SCHEDULED' && (
        <Field id={id + '-time'} label={copy.scheduled} error={errors.time?.message}>
          <input
            type="datetime-local"
            className={inputStyle}
            {...register('time', { validate: (time) => checkTime(time, saved) })}
            {...hint(id + '-time', errors.time?.message)}
          />
        </Field>
      )}
      <Field id={id + '-note'} label={copy.note} error={errors.note?.message}>
        <textarea
          rows={2}
          className={inputStyle + ' block resize-none py-2.5 leading-5'}
          placeholder={copy.optional}
          {...register('note', { validate: (note) => isNote(note) || copy.noteTooLong })}
          {...hint(id + '-note', errors.note?.message)}
        />
      </Field>
      <div>
        <p aria-hidden="true" className="mb-1.5 text-sm leading-5 font-bold">
          {copy.method}
        </p>
        <Toggle
          label={copy.method}
          options={methodCopy}
          value={method}
          className="flex gap-2"
          optionStyle="flex-1 bg-secondary"
          onChange={(next) => {
            setValue('method', next);
          }}
        />
      </div>
      {method === 'password' && (
        <Field id={id + '-password'} label={copy.password} error={errors.password?.message}>
          <input
            type="password"
            autoComplete="new-password"
            className={inputStyle}
            placeholder={locked ? editCopy.keepPassword : undefined}
            {...register('password', {
              onChange: onPasswordChange,
              validate: (password) => {
                if (!password) return locked || copy.passwordRequired;
                return !isPasswordTooLong(password) || entryCopy.passwordTooLong;
              },
            })}
            {...hint(id + '-password', errors.password?.message)}
          />
        </Field>
      )}
      <label className="-mt-1 -mb-2 flex min-h-11 items-center gap-2.25 text-md">
        <input type="checkbox" className="size-4.5 accent-primary" {...register('allowUnlinked')} />
        {copy.allowUnlinked}
      </label>
    </fieldset>
  );
}

/** 一排按鈕選一個，選取的項目以底色標示。 */
function Toggle<Value extends string>({
  label,
  options,
  value,
  className,
  optionStyle,
  onChange,
}: {
  label: string;
  options: Record<Value, string>;
  value: Value;
  className: string;
  optionStyle: string;
  onChange: (value: Value) => void;
}) {
  return (
    <div role="group" aria-label={label} className={className}>
      {(Object.keys(options) as Value[]).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          className={
            'min-h-11 rounded-action text-md font-bold aria-pressed:bg-selected aria-pressed:text-accent ' +
            optionStyle
          }
          onClick={() => {
            onChange(option);
          }}
        >
          {options[option]}
        </button>
      ))}
    </div>
  );
}
