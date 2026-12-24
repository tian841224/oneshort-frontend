import { type ReactNode, type SyntheticEvent, useId } from 'react';
import { commonCopy } from '../i18n/common-copy';
import { Button } from './button';
import { useOnline } from './connectivity';
import { ResponsiveDialog } from './dialog';

/** 只有一組欄位的視窗。送出期間不能關閉，離線或限流倒數時不能送出。 */
export function FormDialog({
  title,
  submit,
  sending,
  cancel = '取消',
  destructive = false,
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
  destructive?: boolean;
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
          <Button
            type="submit"
            form={id}
            disabled={!enabled}
            variant={destructive ? 'danger' : 'default'}
          >
            {seconds ? commonCopy.retryIn(seconds) : pending ? sending : submit}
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
        {!online && <p role="status">{commonCopy.offline}</p>}
      </form>
    </ResponsiveDialog>
  );
}
