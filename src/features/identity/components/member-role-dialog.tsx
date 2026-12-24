import { useId, useState } from 'react';
import { ApiError, errorMessage } from '../../../shared/api';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import { useOnline } from '../../../shared/ui/connectivity';
import { identityCopy as copy, roleCopy } from '../copy';
import { useMemberFields, usePlayerCode } from '../hooks/use-member-fields';
import { useRetrySeconds } from '../hooks/use-retry-seconds';
import {
  useAddCharacter,
  useCharacters,
  useDeleteCharacter,
  useRefreshCharacters,
  useUpdateCharacter,
} from '../queries';
import { hasOtherActive } from '../rules';
import { ConfirmDialog } from './confirm-dialog';
import { FormDialog } from './form-dialog';
import { type RoleInfo, RolesStatus, RoleSummary } from './menu-roles';
import { MemberFields, PlayerCodeField } from './profile-fields';

function message(error: unknown) {
  return error ? errorMessage(error) : undefined;
}

export function AddRoleDialog({
  account,
  onDone,
  onCancel,
}: {
  account: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const form = useMemberFields(true);
  const { mutation, retryAt } = useAddCharacter(account);
  const seconds = Math.max(useRetrySeconds(retryAt), form.profile.jobSeconds);
  return (
    <FormDialog
      title={copy.addRole}
      submit={roleCopy.add}
      sending={roleCopy.adding}
      error={message(mutation.error)}
      ready={form.valid}
      pending={mutation.isPending}
      seconds={seconds}
      onSubmit={() => {
        const character = form.read();
        if (!character) return;
        mutation.mutate(character, {
          onSuccess: onDone,
          onError: (error) => {
            if (form.report(error)) mutation.reset();
          },
        });
      }}
      onCancel={onCancel}
    >
      <MemberFields id={id} form={form} submitting={mutation.isPending} />
    </FormDialog>
  );
}

/** 切換到缺少代碼的角色前先補上。代碼存好後交由選單切換，切換失敗時代碼仍會保留。 */
export function PlayerCodeDialog({
  role,
  onDone,
  onCancel,
}: {
  role: RoleInfo;
  onDone: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const code = usePlayerCode();
  const { mutation, retryAt } = useUpdateCharacter(role.id);
  return (
    <FormDialog
      title={roleCopy.code}
      submit={roleCopy.switch}
      sending={roleCopy.switching}
      error={message(mutation.error)}
      ready={code.valid}
      pending={mutation.isPending}
      seconds={useRetrySeconds(retryAt)}
      onSubmit={() => {
        const player_code = code.read();
        if (!player_code) return;
        mutation.mutate(
          { player_code },
          {
            onSuccess: onDone,
            onError: (error) => {
              if (code.report(error)) mutation.reset();
            },
          },
        );
      }}
      onCancel={onCancel}
    >
      <div className="flex items-center gap-2 rounded-row bg-nav px-2.5 py-2 text-muted">
        <RoleSummary role={role} other />
      </div>
      <PlayerCodeField id={id} code={code} submitting={mutation.isPending} />
    </FormDialog>
  );
}

const manageStyle =
  'min-h-11 flex-1 rounded-action border border-divider text-md font-bold enabled:hover:border-primary disabled:text-muted ';

export function EditRoleDialog({
  account,
  role,
  current,
  onDone,
  onEnable,
  onCancel,
}: {
  account: string;
  role: RoleInfo;
  current: boolean;
  onDone: () => void;
  onEnable: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const form = useMemberFields(true, role);
  const list = useCharacters(account);
  const online = useOnline();
  const refresh = useRefreshCharacters();
  const { mutation: save, retryAt } = useUpdateCharacter(role.id);
  const { mutation: deactivate } = useUpdateCharacter(role.id);
  const remove = useDeleteCharacter(role.id);
  const [confirming, setConfirming] = useState<'deactivate' | 'delete' | null>(null);
  const [failed, setFailed] = useState(false);
  const limited = useRetrySeconds(retryAt);
  const busy = save.isPending || deactivate.isPending || remove.isPending;

  const latest = { list, current };
  const [sent, setSent] = useState(latest);
  // 等待結果期間，編輯和確認視窗都依送出當下的資料顯示，避免還沒有結果就說明不能執行。
  const shown = busy ? sent : latest;
  // 重讀失敗時仍保留上次的清單，確認視窗才不會重新開放送出。
  const roles = shown.list.data ?? [];
  const known = roles.find((item) => item.id === role.id);
  const state = shown.list.isSuccess ? known : undefined;
  const others = hasOtherActive(roles, role.id);
  const last = Boolean(known?.is_active) && !others;
  // 後端保護的是主角色。在其他裝置切換後，主角色可能和這裡的目前角色不同。
  const locked =
    Boolean(known?.is_active) && others && (shown.current || Boolean(known?.is_primary));
  const lockedReason = shown.current
    ? (ERROR_MESSAGES.IDENTITY_PRIMARY_CHARACTER_PROTECTED ?? roleCopy.primaryElsewhere)
    : roleCopy.primaryElsewhere;

  /** 清單已能說明不能停用或刪除時，不重複顯示後端的相同原因。 */
  function failure(error: unknown) {
    const repeated =
      locked && error instanceof ApiError && error.code === 'IDENTITY_PRIMARY_CHARACTER_PROTECTED';
    return repeated ? undefined : message(error);
  }
  function onError() {
    setFailed(true);
  }
  function confirm(action: 'deactivate' | 'delete') {
    deactivate.reset();
    setConfirming(action);
  }
  function leave() {
    // 沒收到結果時可能已經生效。留在視窗內重讀失敗會失去輸入內容，因此離開時才重讀。
    if (failed) refresh();
    onCancel();
  }
  function submitDeactivate() {
    setSent(latest);
    save.reset();
    deactivate.mutate({ is_active: false }, { onSuccess: onDone, onError });
  }

  if (confirming) {
    const deleting = confirming === 'delete';
    const { error, isPending, reset } = deleting ? remove : deactivate;
    return (
      <ConfirmDialog
        title={deleting ? roleCopy.removeTitle(role.name) : roleCopy.deactivateTitle(role.name)}
        lines={
          locked
            ? [lockedReason]
            : deleting
              ? [...(last ? [roleCopy.removeLast] : []), roleCopy.removeHint(role.player_code)]
              : last
                ? [roleCopy.deactivateLast, roleCopy.deactivateHint]
                : []
        }
        confirm={deleting ? roleCopy.remove : roleCopy.deactivate}
        sending={deleting ? roleCopy.removing : roleCopy.deactivating}
        error={failure(error)}
        pending={isPending}
        disabled={locked || list.isFetching}
        seconds={limited}
        onConfirm={() => {
          if (!deleting) {
            submitDeactivate();
            return;
          }
          setSent(latest);
          remove.mutate(undefined, { onSuccess: onDone, onError });
        }}
        onCancel={() => {
          reset();
          setConfirming(null);
        }}
        onClose={leave}
      />
    );
  }

  const unavailable = busy || !online || Boolean(limited) || list.isFetching;
  return (
    <FormDialog
      title={copy.editRole}
      submit={copy.save}
      sending={copy.saving}
      error={failure(save.error ?? deactivate.error)}
      ready={form.valid}
      pending={save.isPending}
      busy={busy}
      seconds={Math.max(limited, form.profile.jobSeconds)}
      onSubmit={() => {
        const character = form.read();
        if (!character) return;
        setSent(latest);
        deactivate.reset();
        save.mutate(character, {
          onSuccess: onDone,
          onError: (error) => {
            onError();
            if (form.report(error)) save.reset();
          },
        });
      }}
      onCancel={leave}
    >
      <MemberFields id={id} form={form} submitting={busy} />
      {!state ? (
        !shown.list.isSuccess && <RolesStatus list={shown.list} />
      ) : locked ? (
        <p className="text-sm leading-5 text-muted">{lockedReason}</p>
      ) : (
        <div className="flex gap-2.5">
          {(!state.is_active || state.player_code) && (
            <button
              type="button"
              className={manageStyle + 'text-body'}
              disabled={unavailable}
              onClick={() => {
                if (!state.is_active) onEnable();
                else if (last) confirm('deactivate');
                else submitDeactivate();
              }}
            >
              {!state.is_active
                ? roleCopy.enableRole
                : deactivate.isPending
                  ? roleCopy.deactivating
                  : roleCopy.deactivate}
            </button>
          )}
          <button
            type="button"
            className={manageStyle + 'text-danger'}
            disabled={unavailable}
            onClick={() => {
              confirm('delete');
            }}
          >
            {roleCopy.remove}
          </button>
        </div>
      )}
    </FormDialog>
  );
}
