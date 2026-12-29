import { ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { type ComponentProps, useEffect, useId, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { RetryButton } from '../../../shared/ui/retry-button';
import { reveal } from '../../../shared/ui/reveal';
import { SettingsDialog } from '../../../shared/ui/theme-settings';
import { Initial } from '../../../shared/ui/initial';
import { useOutside } from '../../../shared/ui/use-outside';
import { identityCopy as copy, linkCopy, pinCopy } from '../copy';
import { useDiscordLink } from '../hooks/use-discord-redirect';
import { useRoleActions } from '../hooks/use-role-actions';
import { useLogout } from '../queries';
import { UnlinkDiscordDialog } from './discord-link-dialog';
import { AddRoleDialog, EditRoleDialog, PlayerCodeDialog } from './member-role-dialog';
import { CurrentRole, Forward, type Me, MemberRoles, type RoleInfo } from './menu-roles';
import type { PinDialog as PinForm } from './pin-dialog';
import { RoleDialog } from './role-dialog';

type Dialog =
  | { kind: 'settings' | 'guest' | 'add' | 'account' | 'pin' | 'unlink' }
  | { kind: 'edit' | 'code'; role: RoleInfo };

const row =
  'flex min-h-11.5 w-full items-center justify-between gap-2 rounded-md px-3 text-left font-bold text-title enabled:hover:bg-secondary disabled:text-muted';

function PinDialog(props: ComponentProps<typeof PinForm>) {
  const online = useOnline();
  const download = useQuery({
    queryKey: ['pin-dialog'],
    queryFn: async () => (await import('./pin-dialog')).PinDialog,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const Form = download.data;
  if (Form) return <Form {...props} />;
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={props.changing ? pinCopy.change : pinCopy.account}
      onClose={props.onCancel}
    >
      {!online || download.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-danger">
            {online ? pinCopy.failed : commonCopy.offline}
          </p>
          <RetryButton query={download} onRetry={download.refetch} />
        </div>
      ) : (
        <p role="status">{pinCopy.loading}</p>
      )}
    </ResponsiveDialog>
  );
}

function Divider() {
  return <div className="mx-1.5 my-2 border-t border-divider" />;
}

function Logout({ logout, disabled }: { logout: ReturnType<typeof useLogout>; disabled: boolean }) {
  const { mutate, isPending, isSuccess, isError } = logout;
  const online = useOnline();
  return (
    <>
      <button
        type="button"
        className={row + ' enabled:text-danger'}
        // 成功後到身分重讀完成前，這個選單仍在畫面上。
        disabled={disabled || !online || isPending || isSuccess}
        onClick={() => {
          mutate();
        }}
      >
        {copy.logout}
      </button>
      {isError && (
        <p ref={reveal} role="alert" className="px-3 pb-1.5 text-sm leading-5 text-danger">
          {copy.logoutFailed}
        </p>
      )}
    </>
  );
}

function LinkDiscord({
  link,
  disabled,
}: {
  link: ReturnType<typeof useDiscordLink>;
  disabled: boolean;
}) {
  const { go, seconds, error } = link;
  const online = useOnline();
  return (
    <>
      <button
        type="button"
        className={row}
        disabled={disabled || !online || seconds > 0}
        onClick={go}
      >
        {seconds ? commonCopy.retryIn(seconds) : copy.link}
        <Forward />
      </button>
      {error && (
        <p ref={reveal} role="alert" className="px-3 pb-1.5 text-sm leading-5 text-danger">
          {error}
        </p>
      )}
    </>
  );
}

export function CharacterMenu({
  me,
  requested,
  onClosed,
  onMembership,
  onFirstCharacter,
  onChangedPin,
  onBanned,
}: {
  me: Me;
  /** 其他頁面完成操作後要求展開選單顯示結果。收合時由 onClosed 清除要求。 */
  requested: boolean;
  onClosed: () => void;
  onMembership: (intent: components['schemas']['IdentityQuickLoginIntent']) => void;
  onFirstCharacter: () => void;
  /** 變更 PIN 後需要重新登入。confirmed 為 false 表示沒收到結果。 */
  onChangedPin: (confirmed: boolean) => void;
  /** 解除 Discord 時才得知帳號遭封禁。登出後選單會消失，說明須由外層保留。 */
  onBanned: (reason: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const open = expanded || requested;
  const logout = useLogout();
  const actions = useRoleActions(me.account.id);
  const link = useDiscordLink(me.account.id);
  // 送出期間收合選單會看不到失敗訊息，誤以為已登出或已切換角色。
  const pinned = open && (logout.isPending || actions.pending || link.leaving);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const guest = me.account.kind === 'GUEST';
  const kind = guest ? copy.guestLabel : copy.member;
  const { character } = me;

  useOutside(root, open && !pinned, () => {
    setOpen(false);
  });

  useEffect(() => {
    // 切換後原本按下的按鈕已經停用或移除，焦點會落到頁面最外層，選單就收不到鍵盤操作。
    if (open && !pinned && document.activeElement === document.body)
      trigger.current?.focus({ preventScroll: true });
  }, [open, pinned]);

  function setOpen(next: boolean) {
    setExpanded(next);
    onClosed();
  }

  function dismiss() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function show(next: Dialog) {
    dismiss();
    setDialog(next);
  }

  function closeDialog() {
    setDialog(null);
  }

  /** 操作完成後重新展開選單，直接顯示結果。 */
  function reopen() {
    setDialog(null);
    actions.clear();
    setOpen(true);
  }

  return (
    <>
      <div
        ref={root}
        className="relative min-w-0 text-md"
        onKeyDown={(event) => {
          if (open && !pinned && event.key === 'Escape') dismiss();
        }}
      >
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          className={
            'flex min-h-11 max-w-full items-center gap-1.75 rounded-full border border-divider bg-menu py-0.5 pr-2 pl-1.75 font-bold text-title hover:border-primary aria-expanded:border-menu-outline aria-expanded:bg-menu-open ' +
            (character?.player_code ? 'w-42.5' : character ? 'w-33.5' : 'w-25.5')
          }
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            // 失敗時選單仍展開，訊息也已捲到可視範圍，重新展開時不再顯示。
            if (!open) {
              if (logout.isError) logout.reset();
              actions.clear();
              link.clear();
            }
            setOpen(pinned || !open);
          }}
        >
          {character && <Initial name={character.name} />}
          {character && <span className="sr-only">{kind}</span>}
          {character?.player_code ? (
            <span className="min-w-0 flex-1 text-center">
              <bdi className="block truncate leading-5">{character.name}</bdi>
              <bdi className="block text-xs leading-4.5 font-normal text-body">
                #{character.player_code}
              </bdi>
            </span>
          ) : (
            <bdi className="min-w-0 flex-1 truncate text-lg">{character?.name ?? kind}</bdi>
          )}
          <ChevronDown
            aria-hidden="true"
            size={14}
            className={open ? 'rotate-180 text-tab' : 'text-muted'}
          />
        </button>
        {open && (
          <div
            id={id}
            className="absolute top-full right-0 z-20 mt-3 max-h-[calc(100dvh-var(--topbar-height)-var(--safe-top)-var(--safe-bottom)-1rem)] w-70 max-w-[calc(100vw-2rem-var(--safe-left)-var(--safe-right))] overflow-auto overscroll-contain rounded-xl border border-menu-border bg-menu px-2.25 pt-2.5 pb-3 text-lg shadow-lg"
          >
            <div className="grid grid-cols-1 gap-1">
              {!guest ? (
                <MemberRoles
                  me={me}
                  actions={actions}
                  disabled={pinned}
                  onEdit={(role) => {
                    show({ kind: 'edit', role });
                  }}
                  onCode={(role) => {
                    show({ kind: 'code', role });
                  }}
                  onAdd={() => {
                    show({ kind: 'add' });
                  }}
                  onFirst={() => {
                    dismiss();
                    onFirstCharacter();
                  }}
                />
              ) : (
                character && (
                  <CurrentRole
                    role={character}
                    tag={copy.guestLabel}
                    disabled={false}
                    onClick={() => {
                      show({ kind: 'guest' });
                    }}
                  />
                )
              )}
            </div>
            <Divider />
            <button
              type="button"
              className={row}
              aria-haspopup="dialog"
              disabled={pinned}
              onClick={() => {
                show({ kind: 'settings' });
              }}
            >
              {copy.settings}
              <Forward />
            </button>
            {!guest && (
              <>
                <button
                  type="button"
                  className={row}
                  aria-haspopup="dialog"
                  disabled={pinned}
                  onClick={() => {
                    show({ kind: me.login_methods.pin ? 'pin' : 'account' });
                  }}
                >
                  {me.login_methods.pin ? pinCopy.change : pinCopy.account}
                  <Forward />
                </button>
                {me.login_methods.discord ? (
                  <button
                    type="button"
                    className={row}
                    aria-haspopup="dialog"
                    disabled={pinned}
                    onClick={() => {
                      show({ kind: 'unlink' });
                    }}
                  >
                    Discord
                    <span className="flex items-center gap-2 text-sm font-normal text-muted">
                      {linkCopy.linked}
                      <Forward />
                    </span>
                  </button>
                ) : (
                  <LinkDiscord link={link} disabled={pinned} />
                )}
              </>
            )}
            <Divider />
            {guest ? (
              <button
                type="button"
                className={row}
                aria-haspopup="dialog"
                onClick={() => {
                  dismiss();
                  onMembership('login');
                }}
              >
                <span className="text-tab">{copy.membership}</span>
                <Forward />
              </button>
            ) : (
              <Logout logout={logout} disabled={pinned} />
            )}
          </div>
        )}
      </div>
      {dialog?.kind === 'settings' && <SettingsDialog onClose={closeDialog} />}
      {dialog?.kind === 'guest' && character && (
        <RoleDialog
          character={character}
          onClose={closeDialog}
          onRegister={() => {
            closeDialog();
            onMembership('register');
          }}
        />
      )}
      {dialog?.kind === 'add' && (
        <AddRoleDialog account={me.account.id} onDone={reopen} onCancel={closeDialog} />
      )}
      {dialog?.kind === 'edit' && (
        <EditRoleDialog
          account={me.account.id}
          role={dialog.role}
          current={dialog.role.id === character?.id}
          onDone={reopen}
          onEnable={() => {
            reopen();
            actions.run('enable', dialog.role.id);
          }}
          onCancel={closeDialog}
        />
      )}
      {(dialog?.kind === 'account' || dialog?.kind === 'pin') && (
        <PinDialog
          key={dialog.kind}
          account={me.account}
          changing={dialog.kind === 'pin'}
          onDone={() => {
            if (dialog.kind === 'account') {
              reopen();
              return;
            }
            closeDialog();
            onChangedPin(true);
          }}
          onUncertain={() => {
            closeDialog();
            onChangedPin(false);
          }}
          onCancel={closeDialog}
        />
      )}
      {dialog?.kind === 'unlink' && (
        <UnlinkDiscordDialog
          me={me}
          onDone={reopen}
          onSetUp={() => {
            setDialog({ kind: 'account' });
          }}
          onBanned={(reason) => {
            closeDialog();
            onBanned(reason);
          }}
          onCancel={closeDialog}
        />
      )}
      {dialog?.kind === 'code' && (
        <PlayerCodeDialog
          role={dialog.role}
          onDone={() => {
            reopen();
            actions.run('switch', dialog.role.id);
          }}
          onCancel={closeDialog}
        />
      )}
    </>
  );
}
