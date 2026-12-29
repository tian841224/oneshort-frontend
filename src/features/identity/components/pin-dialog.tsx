import { useId } from 'react';
import { identityCopy, pinCopy as copy } from '../copy';
import { usePinForm } from '../hooks/use-pin-form';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { AccountField, PinField } from './profile-fields';
import { useIdentityPrompt } from './identity-provider';

/** 第一次設定登入帳號和 PIN，或變更既有的 PIN。 */
export function PinDialog({
  onCancel,
  ...options
}: Parameters<typeof usePinForm>[0] & { onCancel: () => void }) {
  const id = useId();
  const { changing } = options;
  const { pinNotSent } = useIdentityPrompt();
  const { fields, errors, pending, ready, failure, seconds, submit } = usePinForm(
    options,
    pinNotSent,
  );
  return (
    <FormDialog
      title={changing ? copy.change : copy.account}
      submit={changing ? copy.submit : identityCopy.save}
      sending={changing ? copy.changing : identityCopy.saving}
      error={failure}
      ready={ready}
      pending={pending}
      seconds={seconds}
      onSubmit={submit}
      onCancel={onCancel}
    >
      {changing ? (
        <PinField
          id={id + '-current'}
          label={copy.current}
          placeholder={copy.currentPlaceholder}
          field={fields.current_pin}
          error={errors.current_pin}
          creating={false}
          readOnly={pending}
        />
      ) : (
        <AccountField
          id={id + '-account'}
          field={fields.account_name}
          error={errors.account_name}
          hinted
          readOnly={pending}
        />
      )}
      <PinField
        id={id + '-pin'}
        {...(changing && { label: copy.next, placeholder: copy.nextPlaceholder })}
        field={fields.pin}
        error={errors.pin}
        creating
        readOnly={pending}
      />
      {changing && <p className="text-sm leading-5 text-muted">{copy.hint}</p>}
    </FormDialog>
  );
}
