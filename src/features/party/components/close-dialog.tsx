import { ApiError } from '../../../shared/api';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { entryCopy } from '../copy';
import type { Operation } from '../hooks/use-operation';
import { editCopy, pageCopy as copy } from '../page-copy';
import { CloseUnconfirmed } from '../page-queries';
import { usePartyLimits } from '../queries';

/** 這些結果都已經重讀過房間，視窗不必留著，改由房間頁說明。 */
function settled(error: unknown) {
  if (error instanceof CloseUnconfirmed) return copy.closeUnconfirmed;
  return error instanceof ApiError &&
    (error.code === 'PARTY_NOT_FOUND' || error.code === 'ACCESS_FORBIDDEN')
    ? editCopy.stopped(false, false)
    : undefined;
}

export function CloseDialog({
  operation: { run, close, pending = false, text },
  send,
}: {
  operation: Operation;
  send: () => Promise<void>;
}) {
  const { seconds } = usePartyLimits();
  return (
    <FormDialog
      title={copy.close}
      submit={copy.close}
      sending={entryCopy.sending}
      destructive
      error={text}
      ready
      pending={pending}
      seconds={seconds}
      onSubmit={() => void run({ send, settled, leaves: true })}
      onCancel={close}
    >
      <p className="text-md leading-5.5 text-danger">{copy.closeQuestion}</p>
    </FormDialog>
  );
}
