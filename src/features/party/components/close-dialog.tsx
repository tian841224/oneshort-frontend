import { ApiError, errorMessage } from '../../../shared/api';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { entryCopy } from '../copy';
import { editCopy, pageCopy as copy } from '../page-copy';
import { type useCloseParty, usePartyLimits } from '../queries';

export function CloseDialog({
  close: { error, isPending, mutate, reset },
  onClosed,
  onLost,
  onCancel,
}: {
  close: ReturnType<typeof useCloseParty>;
  onClosed: () => void;
  /** 房間還開著，但本人已經不是房主。 */
  onLost: (reason: string) => void;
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
        mutate(undefined, {
          onSuccess: onClosed,
          onError: (reason) => {
            if (
              !(reason instanceof ApiError) ||
              (reason.code !== 'PARTY_NOT_FOUND' && reason.code !== 'ACCESS_FORBIDDEN')
            )
              return;
            reset();
            onLost(editCopy.stopped(false, false));
          },
        });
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
