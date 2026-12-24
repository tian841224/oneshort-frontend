import { type ReactNode, type SyntheticEvent, useId } from 'react';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { guestCopy, identityCopy as copy } from '../copy';

/** 只有一組欄位的視窗。送出期間不能關閉，離線或限流倒數時不能送出。 */
export function FormDialog({
  title,
  submit,
  sending,
  cancel = copy.cancel,
  error,
  ready,
  pending,
  busy = pending,
  seconds,
  onSubmit,
  onCancel,
  onClose = onCancel,
  children,
}: {
  title: string;
  submit: string;
  sending: string;
  cancel?: string;
  error?: string | undefined;
  ready: boolean;
  pending: boolean;
  /** 視窗內另有其他操作正在送出。 */
  busy?: boolean;
  seconds: number;
  onSubmit: () => void;
  onCancel: () => void;
  onClose?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const online = useOnline();
  const enabled = online && ready && !busy && !seconds;
  function handle(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enabled) onSubmit();
  }
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={title}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="secondary"
            className="enabled:text-action"
            disabled={busy}
            onClick={onCancel}
          >
            {cancel}
          </Button>
          <Button type="submit" form={id} disabled={!enabled}>
            {seconds ? guestCopy.retryIn(seconds) : pending ? sending : submit}
          </Button>
        </>
      }
    >
      <form id={id} className="grid gap-4" noValidate autoComplete="off" onSubmit={handle}>
        {children}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {!online && <p role="status">{guestCopy.offline}</p>}
      </form>
    </ResponsiveDialog>
  );
}
