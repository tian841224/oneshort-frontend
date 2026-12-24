import { ApiError, errorMessage } from '../../../shared/api';
import { linkCopy as copy, pinCopy } from '../copy';
import { useRetrySeconds } from '../hooks/use-retry-seconds';
import { useUnlinkDiscord } from '../queries';
import { ConfirmDialog } from './confirm-dialog';
import type { Me } from './menu-roles';

export function UnlinkDiscordDialog({
  me,
  onDone,
  onSetUp,
  onBanned,
  onCancel,
}: {
  me: Me;
  onDone: () => void;
  /** 沒有其他登入方式時，改為設定登入帳號。 */
  onSetUp: () => void;
  onBanned: (reason: string) => void;
  onCancel: () => void;
}) {
  const { mutation, retryAt } = useUnlinkDiscord(me.account.id);
  const { error, isPending } = mutation;
  const seconds = useRetrySeconds(retryAt);
  const refused = error instanceof ApiError && error.code === 'IDENTITY_LAST_LOGIN_METHOD';
  if (!me.login_methods.pin || refused) {
    return (
      <ConfirmDialog
        title={copy.unlinkFailedTitle}
        lines={[copy.onlyDiscord]}
        confirm={pinCopy.account}
        onConfirm={onSetUp}
        onCancel={onCancel}
      />
    );
  }
  return (
    <ConfirmDialog
      title={copy.unlinkTitle}
      lines={[copy.unlinkHint(me.account.account_name ?? '')]}
      confirm={copy.unlink}
      sending={copy.unlinking}
      error={error ? errorMessage(error) : undefined}
      pending={isPending}
      seconds={seconds}
      onConfirm={() => {
        mutation.mutate(undefined, {
          onSuccess: onDone,
          onError: (cause) => {
            if (cause instanceof ApiError && cause.code === 'IDENTITY_ACCOUNT_BANNED')
              onBanned(errorMessage(cause));
          },
        });
      }}
      onCancel={onCancel}
    />
  );
}
