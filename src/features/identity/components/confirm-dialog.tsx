import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { identityCopy as copy } from '../copy';

/** 送出前說明後果的確認視窗。 */
export function ConfirmDialog({
  title,
  lines,
  confirm,
  sending = confirm,
  error,
  pending = false,
  disabled = false,
  seconds = 0,
  onConfirm,
  onCancel,
  onClose = onCancel,
}: {
  title: string;
  lines: readonly string[];
  confirm: string;
  sending?: string;
  error?: string | undefined;
  pending?: boolean;
  disabled?: boolean;
  seconds?: number;
  onConfirm: () => void;
  onCancel: () => void;
  onClose?: () => void;
}) {
  const online = useOnline();
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={title}
      busy={pending}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="secondary"
            className="enabled:text-action"
            disabled={pending}
            onClick={onCancel}
          >
            {copy.cancel}
          </Button>
          <Button disabled={disabled || !online || pending || Boolean(seconds)} onClick={onConfirm}>
            {seconds ? commonCopy.retryIn(seconds) : pending ? sending : confirm}
          </Button>
        </>
      }
    >
      <div className="grid gap-2 py-1 text-lg leading-6.5 wrap-anywhere">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {!online && <p role="status">{commonCopy.offline}</p>}
      </div>
    </ResponsiveDialog>
  );
}
