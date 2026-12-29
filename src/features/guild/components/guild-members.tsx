import { Crown } from 'lucide-react';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { toTaipei } from '../../../shared/time/schedule';
import { Button } from '../../../shared/ui/button';
import { Initial } from '../../../shared/ui/initial';
import type { GuildDetail, GuildMember, PendingRequest } from '../api';
import { guildCopy, roleLabel } from '../copy';
import { formCopy } from '../form-copy';
import { useMemberActions, type GuildMembersProps } from '../hooks/use-member-actions';
import { memberCopy as copy } from '../member-copy';
import { useGuildMembers, useJoinRequests } from '../queries';
import { canReview, canManageRole, canKick } from '../rules';
import { MemberDialog } from './member-dialog';
import { MemberList } from './member-list';

type Actions = ReturnType<typeof useMemberActions>;

export function GuildMembers(props: GuildMembersProps) {
  return canReview(props.guild.my_role) ? <ManagedRoster {...props} /> : <Roster {...props} />;
}

function ManagedRoster(props: GuildMembersProps) {
  const requests = useJoinRequests(props.guild.id, props.suspended ? null : props.accountId);
  return <Roster {...props} requests={requests} />;
}

function Roster(props: GuildMembersProps & { requests?: ReturnType<typeof useJoinRequests> }) {
  const { guild, accountId, requests } = props;
  const members = useGuildMembers(guild, props.suspended ? null : accountId);
  const actions = useMemberActions(props, members, requests);
  return (
    <div className="relative grid gap-6 lg:gap-8">
      {!props.suspended && (
        <>
          {actions.notice && (
            <p role="alert" className="text-md text-danger">
              {actions.notice}
            </p>
          )}
          {!!actions.seconds && !actions.dialog && (
            <p role="status" className="text-md text-danger">
              {commonCopy.retryIn(actions.seconds)}
            </p>
          )}
          {requests && (
            <MemberList<PendingRequest>
              query={requests}
              title={copy.reviews}
              empty={copy.noRequests}
            >
              {(request) => <Applicant target={request} actions={actions} />}
            </MemberList>
          )}
          <MemberList<GuildMember> query={members} title={copy.roster} empty={copy.empty}>
            {(member) => (
              <Member
                target={member}
                role={guild.my_role}
                self={member.account_id === accountId}
                actions={actions}
              />
            )}
          </MemberList>
          <Button
            variant="secondary"
            className="justify-self-start enabled:text-danger enabled:hover:underline"
            aria-haspopup="dialog"
            disabled={actions.disabled({ kind: 'leave' })}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              actions.select({ kind: 'leave' });
            }}
          >
            {copy.leave}
          </Button>
        </>
      )}
      {actions.dialog && <MemberDialog choice={actions.dialog} actions={actions} guild={guild} />}
    </div>
  );
}

function Player({ target }: { target: GuildMember | PendingRequest }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]">
      <bdi className="text-lg font-bold text-title lg:text-base">
        {target.display_name ?? guildCopy.unknownName}
      </bdi>
      {target.player_code && <bdi className="text-sm lg:text-md">#{target.player_code}</bdi>}
    </span>
  );
}
function Applicant({ target, actions }: { target: PendingRequest; actions: Actions }) {
  const disabled = actions.disabled({ kind: 'accept', target });
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-surface px-3 py-3 lg:gap-4 lg:px-5 lg:py-4">
      <Initial name={target.display_name ?? guildCopy.unknownName} size="list" other />
      <Player target={target} />
      <div className="flex shrink-0 gap-2">
        <Button
          disabled={disabled}
          className="px-3"
          onClick={() => {
            actions.select({ kind: 'accept', target });
          }}
        >
          {actions.processing(target) ? formCopy.sending : copy.accept}
        </Button>
        <Button
          disabled={disabled}
          variant="secondary"
          className="px-3"
          aria-haspopup="dialog"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            actions.select({ kind: 'reject', target });
          }}
        >
          {copy.reject}
        </Button>
      </div>
    </div>
  );
}
function Member({
  target,
  role,
  self,
  actions,
}: {
  target: GuildMember;
  role: GuildDetail['my_role'];
  self: boolean;
  actions: Actions;
}) {
  const leader = target.role === 'LEADER';
  const manage = canManageRole(role, target.role, self);
  const kick = canKick(role, target.role, self);
  const disabled = actions.disabled({ kind: 'kick', target });
  return (
    <div
      className={
        'flex flex-wrap items-center justify-end gap-2.5 rounded-lg border-l-4 py-3 pr-3 pl-2 lg:gap-4 lg:py-4 lg:pr-5 lg:pl-4 ' +
        (self ? 'border-accent bg-selected' : 'border-transparent bg-surface')
      }
    >
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-2.5 lg:gap-4">
        <Initial name={target.display_name ?? guildCopy.unknownName} size="list" other={!self} />
        <div className="min-w-0 flex-1">
          <Player target={target} />
          <time dateTime={target.joined_at} className="mt-1 block text-sm text-muted">
            {copy.joined} {toTaipei(target.joined_at).replace('T', ' ')}
          </time>
        </div>
        <span
          className={
            'flex shrink-0 items-center gap-1.5 text-md font-bold lg:text-lg ' +
            (leader ? 'text-accent' : 'text-body')
          }
        >
          {leader && <Crown size={18} aria-hidden="true" />}
          {roleLabel(target.role)}
        </span>
      </div>
      {kick && (
        <div className="flex flex-wrap justify-end gap-2">
          {manage && (
            <>
              <Button
                variant="secondary"
                className="px-2.5"
                disabled={disabled}
                onClick={() => {
                  actions.select({ kind: 'role', target });
                }}
              >
                {actions.processing(target)
                  ? formCopy.sending
                  : target.role === 'OFFICER'
                    ? copy.demote
                    : copy.promote}
              </Button>
              <Button
                variant="secondary"
                className="px-2.5"
                disabled={disabled}
                aria-haspopup="dialog"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  actions.select({ kind: 'transfer', target });
                }}
              >
                {copy.transfer}
              </Button>
            </>
          )}
          <Button
            variant="secondary"
            className="px-2.5 enabled:text-danger enabled:hover:underline"
            disabled={disabled}
            aria-haspopup="dialog"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              actions.select({ kind: 'kick', target });
            }}
          >
            {copy.remove}
          </Button>
        </div>
      )}
    </div>
  );
}
