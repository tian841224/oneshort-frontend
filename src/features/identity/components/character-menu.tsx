import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { errorMessage } from '../../../shared/api';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { SettingsDialog } from '../../../shared/ui/theme-settings';
import { catalogName, useJobClasses } from '../../catalog';
import { guestCopy, identityCopy as copy } from '../copy';
import { useRetrySeconds } from '../hooks/use-retry-seconds';
import { retryDeadline, useCharacters, useLogout } from '../queries';
import { Initial } from './initial';
import { RoleDialog } from './role-dialog';

type Me = components['schemas']['IdentityMeResponse'];
type Character = NonNullable<Me['character']>;

const row =
  'flex min-h-11.5 w-full items-center justify-between gap-2 rounded-md px-3 text-left font-bold text-title enabled:hover:bg-secondary disabled:text-muted';
const status = 'px-2.5 py-3 text-sm leading-5 text-muted';

function Divider() {
  return <div className="mx-1.5 my-2 border-t border-divider" />;
}

function Forward() {
  return <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-muted" />;
}

function RoleRow({
  character,
  tag,
  onClick,
}: {
  character: Pick<Character, 'name' | 'player_code' | 'job_class_id' | 'level'>;
  /** 目前角色的標籤。沒有標籤的是可以切換的其他角色。 */
  tag?: string;
  onClick?: (() => void) | undefined;
}) {
  const jobs = useJobClasses();
  return (
    <button
      type="button"
      className={
        'flex min-h-15 w-full items-center gap-2 rounded-row px-2.5 py-2 text-left text-muted ' +
        (tag ? 'bg-current-role' : 'hover:bg-secondary')
      }
      onClick={onClick}
    >
      <Initial name={character.name} size="menu" other={!tag} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2 leading-5.5">
          <bdi className="truncate font-bold text-title">{character.name}</bdi>
          {character.player_code && (
            <bdi className="shrink-0 text-xs text-body">#{character.player_code}</bdi>
          )}
        </span>
        <span className="block text-xs leading-5">
          {catalogName(jobs.data, character.job_class_id)} · Lv. {character.level}
        </span>
      </span>
      {tag ? (
        <>
          <span className="shrink-0 rounded-full bg-badge px-2.5 text-xs leading-6.5 font-bold text-badge-text">
            {tag}
          </span>
          <Forward />
        </>
      ) : (
        <span className="shrink-0 px-3 text-sm leading-6.5 font-bold text-tab">
          {copy.switchRole}
        </span>
      )}
    </button>
  );
}

function AddRole({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className="group flex min-h-12 w-full items-center gap-2 rounded-row px-2.5 text-left font-bold text-title enabled:hover:bg-secondary disabled:text-muted"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="grid w-9 shrink-0 place-items-center text-tab group-disabled:text-muted">
        <Plus aria-hidden="true" size={20} />
      </span>
      {children}
    </button>
  );
}

// 矮螢幕的選單需要捲動，新出現的訊息可能在可視範圍外。
function reveal(node: HTMLElement | null) {
  node?.scrollIntoView({ block: 'nearest' });
}

function Logout({ logout }: { logout: ReturnType<typeof useLogout> }) {
  const { mutate, isPending, isSuccess, isError } = logout;
  const online = useOnline();
  return (
    <>
      <button
        type="button"
        className={row + ' enabled:text-danger'}
        // 成功後到身分重讀完成前，這個選單仍在畫面上。
        disabled={!online || isPending || isSuccess}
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

function OtherRoles({ account, current }: { account: string; current: string }) {
  const list = useCharacters(account);
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(list.error, list.errorUpdatedAt));
  if (list.isSuccess) {
    return list.data
      .filter(({ id }) => id !== current)
      .map((character) => <RoleRow key={character.id} character={character} />);
  }
  if (!online) {
    return (
      <p role="status" className={status}>
        {guestCopy.offline}
      </p>
    );
  }
  if (list.isPending) {
    return (
      <p role="status" className={status}>
        {copy.loadingCharacters}
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
      <p role="alert" className="text-sm leading-5 text-danger">
        {errorMessage(list.error)}
      </p>
      <Button
        variant="secondary"
        disabled={Boolean(seconds) || list.isFetching}
        onClick={() => {
          void list.refetch();
        }}
      >
        {seconds ? guestCopy.retryIn(seconds) : copy.retry}
      </Button>
    </div>
  );
}

export function CharacterMenu({
  me,
  onMembership,
  onFirstCharacter,
}: {
  me: Me;
  onMembership: (intent: components['schemas']['IdentityQuickLoginIntent']) => void;
  onFirstCharacter: () => void;
}) {
  const [open, setOpen] = useState(false);
  const logout = useLogout();
  // 送出期間收合選單會看不到失敗訊息，誤以為已登出。
  const pinned = open && logout.isPending;
  const [dialog, setDialog] = useState<'settings' | 'role' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const guest = me.account.kind === 'GUEST';
  const kind = guest ? copy.guestLabel : copy.member;
  const { character } = me;

  useEffect(() => {
    if (!open || pinned) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open, pinned]);

  function dismiss() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function closeDialog() {
    setDialog(null);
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
            if (!open && logout.isError) logout.reset();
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
              {character ? (
                <RoleRow
                  character={character}
                  tag={guest ? copy.guestLabel : copy.current}
                  onClick={
                    guest
                      ? () => {
                          dismiss();
                          setDialog('role');
                        }
                      : undefined
                  }
                />
              ) : (
                <p className={status}>{copy.noCharacter}</p>
              )}
              {!guest &&
                (character ? (
                  <>
                    <OtherRoles account={me.account.id} current={character.id} />
                    <AddRole disabled={pinned}>{copy.addRole}</AddRole>
                  </>
                ) : (
                  <AddRole
                    disabled={pinned}
                    onClick={() => {
                      dismiss();
                      onFirstCharacter();
                    }}
                  >
                    {guestCopy.title}
                  </AddRole>
                ))}
            </div>
            <Divider />
            <button
              type="button"
              className={row}
              aria-haspopup="dialog"
              disabled={pinned}
              onClick={() => {
                dismiss();
                setDialog('settings');
              }}
            >
              {copy.settings}
              <Forward />
            </button>
            {!guest && (
              <button type="button" className={row} disabled={pinned}>
                {copy.link}
                <Forward />
              </button>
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
              <Logout logout={logout} />
            )}
          </div>
        )}
      </div>
      {dialog === 'settings' && <SettingsDialog onClose={closeDialog} />}
      {dialog === 'role' && character && (
        <RoleDialog
          character={character}
          onClose={closeDialog}
          onRegister={() => {
            closeDialog();
            onMembership('register');
          }}
        />
      )}
    </>
  );
}
