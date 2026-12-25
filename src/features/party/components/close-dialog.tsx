import { errorMessage } from '../../../shared/api';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { entryCopy, pageCopy as copy } from '../copy';
import { type useCloseParty, usePartyLimits } from '../queries';

export function CloseDialog({
  close: { error, isPending, mutate, reset },
  onClosed,
  onCancel,
}: {
  close: ReturnType<typeof useCloseParty>;
  onClosed: () => void;
  onCancel: () => void;
}) {
  const { seconds } = usePartyLimits();
  return (
    <FormDialog
      title={copy.close}
      submit={copy.close}
      sending={entryCopy.sending}
      destructive
      error={error ? errorMessage(error) : undefined}
      ready
      pending={isPending}
      seconds={seconds}
      onSubmit={() => {
        mutate(undefined, { onSuccess: onClosed });
      }}
      onCancel={() => {
        reset();
        onCancel();
      }}
    >
      <p className="text-md leading-5.5 text-danger">{copy.closeQuestion}</p>
    </FormDialog>
  );
}
