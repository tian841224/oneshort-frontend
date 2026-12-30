import { type ReactNode, type SyntheticEvent, useId } from 'react';
import { commonCopy } from '../i18n/common-copy';
import { Button } from './button';
import { useOnline } from './connectivity';
import { ResponsiveDialog } from './dialog';
import { reveal } from './reveal';

/** 單一表單預設使用對話框，傳入頁內標題時改在同一列顯示操作按鈕。 */
export function FormDialog({
  title,
  inlineHeading,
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
  inlineHeading?: ReactNode;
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
  const actions = (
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
        className={inlineHeading ? 'px-3 lg:px-4' : undefined}
        variant={destructive ? 'danger' : 'default'}
      >
        {seconds ? commonCopy.retryIn(seconds) : pending ? sending : submit}
      </Button>
    </>
  );
  const form = (
    <form
      id={id}
      aria-label={inlineHeading ? title : undefined}
      aria-busy={inlineHeading ? busy : undefined}
      className={inlineHeading ? 'grid min-w-0 max-w-2xl gap-3.5' : 'grid gap-4'}
      noValidate
      autoComplete="off"
      onSubmit={handle}
    >
      {inlineHeading && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {inlineHeading}
          <div className="ml-auto flex flex-wrap justify-end gap-2">{actions}</div>
        </div>
      )}
      {error && (
        <p ref={reveal} role="alert" className="text-md leading-5.5 text-danger">
          {error}
        </p>
      )}
      {!online && (
        <p ref={reveal} role="status" className="text-md leading-5.5 text-danger">
          {commonCopy.offline}
        </p>
      )}
      {children}
    </form>
  );
  if (inlineHeading) return form;
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={title}
      busy={busy}
      onClose={onClose}
      footer={actions}
    >
      {form}
    </ResponsiveDialog>
  );
}
