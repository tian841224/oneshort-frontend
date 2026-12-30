import { Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../../shared/ui/button';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { control, Field, FieldError, hint } from '../../../shared/ui/field';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { Select, selectStyle } from '../../../shared/ui/select';
import type { JoinMode } from '../api';
import { joinCopy } from '../copy';
import { formCopy as copy, joinChoices } from '../form-copy';
import { useGuildForm, type GuildFormProps } from '../hooks/use-guild-form';
import { guildIcon } from '../icons';
import { isGuildName, isGuildPassword } from '../rules';
import { sectionStyle } from './guild-card';
import { IconPicker } from './icon-picker';

type Props = GuildFormProps & { inline?: boolean; recovery?: ReactNode };

export function GuildForm(props: Props) {
  if (props.guild && props.guild.my_role !== 'LEADER') return null;
  return <Form key={props.accountId} {...props} />;
}

function Form(props: Props) {
  const id = useId();
  const { guild, onClose, disabled } = props;
  const inline = !!guild && props.inline;
  const {
    form: { register, setValue, clearErrors },
    mode,
    keep,
    icon,
    errors,
    locked,
    ready,
    pending,
    seconds,
    verify,
    view,
    send,
    pick,
    choose,
    ask,
    back,
    error,
    changePassword,
    isValidDescription,
  } = useGuildForm(props);
  const previous = useRef(view);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const disbandTrigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (inline && view === 'form') {
      if (previous.current === 'picker') pickerTrigger.current?.focus();
      if (previous.current === 'disband') disbandTrigger.current?.focus();
    }
    previous.current = view;
  }, [inline, view]);

  function changeMode(value: JoinMode) {
    setValue('mode', value);
    clearErrors(['mode', 'password']);
    if (value !== 'PASSWORD') setValue('password', '');
  }

  // 確認身分或權限前只顯示重試，讓原表單保留草稿和核對結果所需的鍵。
  if (props.recovery) {
    return (
      <ResponsiveDialog
        open
        mode="compact"
        title={guild ? copy.settings : copy.create}
        busy={pending}
        onClose={onClose}
      >
        {props.recovery}
      </ResponsiveDialog>
    );
  }
  if (view === 'picker') {
    return (
      <IconPicker selected={icon.version} disabled={locked} onSelect={choose} onClose={back} />
    );
  }
  if (view === 'disband' && guild) {
    return (
      <FormDialog
        title={copy.disband}
        submit={verify ? copy.verify : copy.disband}
        sending={copy.sending}
        cancel={verify ? copy.close : copy.back}
        destructive
        error={error}
        ready={!disabled}
        pending={pending}
        seconds={seconds}
        onSubmit={send}
        onCancel={verify ? onClose : back}
      >
        <div className="flex items-center gap-3 rounded-row bg-secondary p-3">
          <img
            referrerPolicy="no-referrer"
            src={guildIcon(guild.icon_version).src}
            alt=""
            className="size-14"
          />
          <div className="min-w-0">
            <p className="font-bold text-title">{guild.name}</p>
            <p className="text-md text-muted">{copy.count(guild.member_count)}</p>
          </div>
        </div>
        <p className="text-md leading-5.5 text-danger">{copy.disbandWarning}</p>
      </FormDialog>
    );
  }

  return (
    <FormDialog
      title={guild ? copy.settings : copy.create}
      inlineHeading={inline && <h3 className={sectionStyle}>{copy.settings}</h3>}
      submit={verify ? copy.verify : guild ? copy.save : copy.create}
      sending={copy.sending}
      cancel={verify ? copy.close : copy.cancel}
      error={error}
      ready={ready}
      pending={pending}
      seconds={seconds}
      onSubmit={send}
      onCancel={onClose}
    >
      <fieldset disabled={locked} className="grid min-w-0 gap-3.5">
        <div className="flex items-center gap-3">
          <img referrerPolicy="no-referrer" alt={copy.icon} src={icon.src} className="size-14" />
          <Button ref={pickerTrigger} variant="secondary" aria-haspopup="dialog" onClick={pick}>
            {copy.choose}
          </Button>
        </div>
        <Field id={id + '-name'} label={copy.name} error={errors.name?.message}>
          <input
            className={control}
            {...register('name', {
              validate: (value) =>
                isGuildName(value) || (value.trim() ? copy.nameTooLong : copy.nameRequired),
            })}
            {...hint(id + '-name', errors.name?.message)}
          />
        </Field>
        <Field
          id={id + '-description'}
          label={copy.description}
          error={errors.description?.message}
        >
          <textarea
            rows={inline ? 3 : 4}
            className={control + ' block resize-none py-2.5 leading-5'}
            placeholder={copy.optional}
            {...register('description', {
              validate: (value) => isValidDescription(value) || copy.descriptionTooLong,
            })}
            {...hint(id + '-description', errors.description?.message)}
          />
        </Field>
        {inline ? (
          <Field id={id + '-mode'} label={copy.mode} error={errors.mode?.message}>
            <Select>
              <select
                className={selectStyle}
                value={mode}
                onChange={(event) => {
                  changeMode(event.currentTarget.value as JoinMode);
                }}
                {...hint(id + '-mode', errors.mode?.message)}
              >
                {Object.entries(joinCopy).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Select>
          </Field>
        ) : (
          <fieldset>
            <legend className="mb-1.5 text-sm leading-5 font-bold">{copy.mode}</legend>
            <div className="flex gap-2">
              {(Object.keys(joinChoices) as JoinMode[]).map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={mode === value}
                  className="min-h-11 flex-1 rounded-action bg-secondary text-md font-bold aria-pressed:bg-selected aria-pressed:text-accent"
                  onClick={() => {
                    changeMode(value);
                  }}
                >
                  {joinChoices[value]}
                </button>
              ))}
            </div>
            {errors.mode?.message && (
              <FieldError id={id + '-mode'}>{errors.mode.message}</FieldError>
            )}
          </fieldset>
        )}
        {mode === 'PASSWORD' && (
          <Field id={id + '-password'} label={copy.password} error={errors.password?.message}>
            <input
              className={control}
              type="password"
              autoComplete="new-password"
              placeholder={keep ? copy.keepPassword : undefined}
              {...register('password', {
                onChange: changePassword,
                validate: (value) =>
                  isGuildPassword(value, keep) ||
                  (value ? copy.passwordTooLong : copy.passwordRequired),
              })}
              {...hint(id + '-password', errors.password?.message)}
            />
          </Field>
        )}
        {guild && (
          <Button
            ref={disbandTrigger}
            aria-haspopup="dialog"
            variant="secondary"
            className="justify-self-start enabled:text-danger enabled:hover:underline"
            onClick={ask}
          >
            {inline && <Trash2 aria-hidden="true" />}
            {copy.disband}
          </Button>
        )}
      </fieldset>
    </FormDialog>
  );
}
