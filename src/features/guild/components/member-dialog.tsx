import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { control, Field, hint } from '../../../shared/ui/field';
import { FormDialog } from '../../../shared/ui/form-dialog';
import type { GuildDetail } from '../api';
import { guildCopy } from '../copy';
import { formCopy } from '../form-copy';
import type { MemberChoice, useMemberActions } from '../hooks/use-member-actions';
import { memberCopy as copy } from '../member-copy';
import { isReviewReason } from '../rules';

function prompt(choice: MemberChoice, guild: GuildDetail) {
  switch (choice.kind) {
    case 'accept':
      return { title: copy.accept, submit: commonCopy.retry };
    case 'role':
      return {
        title: choice.target.role === 'OFFICER' ? copy.demote : copy.promote,
        submit: commonCopy.retry,
      };
    case 'reject':
      return { title: copy.rejectTitle, submit: copy.verifyReject };
    case 'kick':
      return { title: copy.removeTitle, submit: copy.verifyRemove, warning: copy.removeWarning };
    case 'transfer':
      return { title: copy.transfer, submit: copy.verifyTransfer, warning: copy.transferWarning };
    case 'leave':
      return {
        title: copy.leave,
        submit: copy.verifyLeave,
        warning: guild.my_role === 'LEADER' ? copy.leaderWarning : copy.leaveWarning,
      };
  }
}

export function MemberDialog({
  choice,
  guild,
  actions,
}: {
  choice: MemberChoice;
  guild: GuildDetail;
  actions: ReturnType<typeof useMemberActions>;
}) {
  const id = useId();
  const { register, control: form } = useForm({ defaultValues: { reason: '' } });
  const reason = useWatch({ control: form, name: 'reason' });
  if (actions.checking) return null;
  const invalid = !isReviewReason(reason);
  const fieldError = invalid
    ? reason.includes('\0')
      ? copy.invalidReason
      : copy.reasonTooLong
    : actions.fieldError;
  const { title, submit, warning } = prompt(choice, guild);
  const target = 'target' in choice ? choice.target : null;
  return (
    <FormDialog
      title={title}
      submit={actions.verify ? formCopy.verify : submit}
      sending={formCopy.sending}
      cancel={actions.verify ? formCopy.close : formCopy.cancel}
      destructive={!!warning}
      ready={actions.ready && !fieldError}
      seconds={actions.seconds}
      pending={actions.pending}
      error={actions.error}
      onSubmit={() => {
        actions.submit(reason);
      }}
      onCancel={actions.cancel}
    >
      <p className="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-secondary p-3 [overflow-wrap:anywhere]">
        <bdi className="font-bold text-title">
          {target ? (target.display_name ?? guildCopy.unknownName) : guild.name}
        </bdi>
        {target?.player_code && <bdi className="text-md">#{target.player_code}</bdi>}
      </p>
      {warning && <p className="text-md leading-5.5 text-danger">{warning}</p>}
      {choice.kind === 'reject' && (
        <Field id={id} label={copy.reason} error={fieldError}>
          <textarea
            className={control + ' block resize-none py-2.5 leading-5'}
            rows={4}
            disabled={actions.pending || actions.verify}
            {...register('reason', { onChange: actions.clearField })}
            {...hint(id, fieldError)}
          />
        </Field>
      )}
    </FormDialog>
  );
}
