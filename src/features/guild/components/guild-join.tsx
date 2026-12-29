import { useId } from 'react';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { control, Field, hint } from '../../../shared/ui/field';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { useIdentityPrompt } from '../../identity';
import type { GuildDetail } from '../api';
import { formCopy } from '../form-copy';
import { useGuildJoin } from '../hooks/use-guild-join';
import { joinButtons, joinActionCopy as copy } from '../join-copy';

interface Props {
  guild: GuildDetail;
  accountId: string | null;
  disabled: boolean;
  suspended?: boolean;
}

export function GuildJoin({ guild, accountId, disabled, suspended = false }: Props) {
  const { me, openLogin } = useIdentityPrompt();
  const online = useOnline();
  if (!accountId) {
    if (suspended) return null;
    return (
      <Button
        aria-haspopup="dialog"
        disabled={disabled || !online}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          openLogin({
            source: null,
            intent: me.data?.account.kind === 'GUEST' ? 'register' : 'login',
          });
        }}
      >
        {joinButtons[guild.join_mode]}
      </Button>
    );
  }
  return (
    <MemberJoin
      key={guild.id + ':' + accountId}
      guild={guild}
      accountId={accountId}
      disabled={disabled || !online}
      suspended={suspended}
    />
  );
}

function MemberJoin({
  guild,
  accountId,
  disabled,
  suspended = false,
}: Props & { accountId: string }) {
  const id = useId();
  const join = useGuildJoin(guild, accountId, disabled, suspended);
  if (suspended) return null;
  const mode = guild.join_mode;
  const label = join.verify && !join.open ? formCopy.verify : joinButtons[mode];
  if (join.waiting) {
    return (
      <span role="status" className="text-md font-bold text-accent">
        {copy.waiting}
      </span>
    );
  }
  return (
    <div className="grid justify-items-end gap-2">
      <Button
        aria-haspopup={mode === 'PASSWORD' ? 'dialog' : undefined}
        disabled={join.blocked}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          join.start();
        }}
      >
        {join.seconds && !join.open
          ? commonCopy.retryIn(join.seconds)
          : join.pending && !join.open
            ? formCopy.sending
            : label}
      </Button>
      {!join.open && join.failure && (
        <p role="alert" className="text-md text-danger">
          {join.failure}
        </p>
      )}
      {join.open && (
        <FormDialog
          title={copy.submit}
          submit={join.verify ? formCopy.verify : copy.submit}
          sending={formCopy.sending}
          cancel={join.verify ? formCopy.close : formCopy.cancel}
          error={join.failure}
          ready={join.ready}
          pending={join.pending}
          seconds={join.seconds}
          onSubmit={join.submit}
          onCancel={join.close}
        >
          <Field id={id} label={formCopy.password} error={join.passwordError}>
            <input
              type="password"
              autoComplete="off"
              disabled={disabled || join.pending || join.verify}
              className={control}
              {...join.field}
              {...hint(id, join.passwordError)}
            />
          </Field>
        </FormDialog>
      )}
    </div>
  );
}
