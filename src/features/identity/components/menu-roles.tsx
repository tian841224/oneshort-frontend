import { ChevronRight, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { Initial } from '../../../shared/ui/initial';
import { catalogName, useJobClasses } from '../../catalog';
import { guestCopy, identityCopy as copy, roleCopy } from '../copy';
import type { useRoleActions } from '../hooks/use-role-actions';
import { useCharacters } from '../queries';
import { otherRoles } from '../rules';

export type Role = components['schemas']['IdentityCharacterResponse'];
export type Me = components['schemas']['IdentityMeResponse'];
export type RoleInfo = Pick<Role, 'id' | 'name' | 'player_code' | 'job_class_id' | 'level'>;

export const statusStyle = 'px-2.5 py-3 text-sm leading-5 text-muted';

// 矮螢幕的選單需要捲動，新出現的訊息可能在可視範圍外。
export function reveal(node: HTMLElement | null) {
  node?.scrollIntoView({ block: 'nearest' });
}

export function Forward() {
  return <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-muted" />;
}

export function RoleSummary({
  role,
  other = false,
  inactive = false,
}: {
  role: RoleInfo;
  other?: boolean;
  inactive?: boolean;
}) {
  const jobs = useJobClasses();
  return (
    <>
      <Initial name={role.name} size="menu" other={other} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2 leading-5.5">
          <bdi className={'truncate font-bold ' + (inactive ? 'text-muted' : 'text-title')}>
            {role.name}
          </bdi>
          {role.player_code && (
            <bdi className="shrink-0 text-xs text-body">#{role.player_code}</bdi>
          )}
        </span>
        <span className="block text-xs leading-5">
          {catalogName(jobs.data, role.job_class_id)} · Lv. {role.level}
        </span>
      </span>
    </>
  );
}

const nameStyle = 'flex min-h-15 items-center gap-2 rounded-row py-2 pl-2.5 text-left text-muted ';

export function CurrentRole({
  role,
  tag,
  editable = false,
  disabled,
  onClick,
}: {
  role: RoleInfo;
  tag: string;
  /** 點選後直接編輯。訪客先開啟「我的角色」。 */
  editable?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={nameStyle + 'w-full bg-current-role pr-2.5'}
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={onClick}
    >
      {editable && <span className="sr-only">{roleCopy.edit}</span>}
      <RoleSummary role={role} />
      <span className="shrink-0 rounded-full bg-badge px-2.5 text-xs leading-6.5 font-bold text-badge-text">
        {tag}
      </span>
      <Forward />
    </button>
  );
}

function OtherRole({
  role,
  actions,
  disabled,
  onEdit,
  onSwitch,
}: {
  role: Role;
  actions: ReturnType<typeof useRoleActions>;
  disabled: boolean;
  onEdit: () => void;
  onSwitch: () => void;
}) {
  const attempt = actions.attempt?.id === role.id ? actions.attempt : null;
  const sending = attempt && attempt.error === undefined;
  const label = role.is_active ? roleCopy.switch : roleCopy.enable;
  // 啟用的回應遺失但重讀後已啟用，就不再顯示失敗。
  const error = attempt?.action === 'enable' && role.is_active ? undefined : attempt?.error;
  return (
    <div>
      <div className="flex items-center">
        <button
          type="button"
          className={nameStyle + 'min-w-0 flex-1 enabled:hover:bg-secondary'}
          aria-haspopup="dialog"
          disabled={disabled}
          onClick={onEdit}
        >
          <span className="sr-only">{roleCopy.edit}</span>
          <RoleSummary role={role} other inactive={!role.is_active} />
        </button>
        <button
          type="button"
          className="min-h-11 min-w-12.5 shrink-0 rounded-row px-3 text-sm font-bold text-tab enabled:hover:bg-secondary disabled:text-muted"
          aria-label={sending ? undefined : label + role.name}
          disabled={disabled || actions.blocked}
          onClick={() => {
            if (role.is_active) onSwitch();
            else actions.run('enable', role.id);
          }}
        >
          {sending ? (attempt.action === 'switch' ? roleCopy.switching : roleCopy.enabling) : label}
        </button>
      </div>
      {error && (
        <p
          ref={reveal}
          role="alert"
          className="pr-2.5 pb-1.5 pl-13.5 text-sm leading-5 text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function AddRole({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="group flex min-h-12 w-full items-center gap-2 rounded-row px-2.5 text-left font-bold text-title enabled:hover:bg-secondary disabled:text-muted"
      aria-haspopup="dialog"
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

/** 角色清單尚未讀到時的狀態與重試。 */
export function RolesStatus({ list }: { list: ReturnType<typeof useCharacters> }) {
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(list.error, list.errorUpdatedAt));
  if (!online || list.isPending) {
    return (
      <p role="status" className={statusStyle}>
        {online ? copy.loadingCharacters : commonCopy.offline}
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
        {seconds ? commonCopy.retryIn(seconds) : copy.retry}
      </Button>
    </div>
  );
}

export function MemberRoles({
  me,
  actions,
  disabled,
  onEdit,
  onCode,
  onAdd,
  onFirst,
}: {
  me: Me;
  actions: ReturnType<typeof useRoleActions>;
  disabled: boolean;
  onEdit: (role: RoleInfo) => void;
  onCode: (role: RoleInfo) => void;
  onAdd: () => void;
  onFirst: () => void;
}) {
  const list = useCharacters(me.account.id);
  const { character } = me;
  const others = list.isSuccess ? otherRoles(list.data, character?.id) : [];
  const first = !character && !others.length;
  return (
    <>
      {character && (
        <CurrentRole
          role={character}
          tag={copy.current}
          editable
          disabled={disabled}
          onClick={() => {
            onEdit(character);
          }}
        />
      )}
      {others.map((role) => (
        <OtherRole
          key={role.id}
          role={role}
          actions={actions}
          disabled={disabled}
          onEdit={() => {
            onEdit(role);
          }}
          onSwitch={() => {
            if (role.player_code) actions.run('switch', role.id);
            else onCode(role);
          }}
        />
      ))}
      {!list.isSuccess && <RolesStatus list={list} />}
      {first && list.isSuccess && <p className={statusStyle}>{copy.noCharacter}</p>}
      <AddRole disabled={disabled} onClick={first ? onFirst : onAdd}>
        {first ? guestCopy.title : copy.addRole}
      </AddRole>
    </>
  );
}
