import { Crown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Initial } from '../../../shared/ui/initial';
import { catalogName } from '../../catalog';
import type { OwnCharacter } from '../../identity';
import { entryCopy, joinCopy, memberCopy, pageCopy as copy, roomCopy, seatCopy } from '../copy';
import type { OwnApplication, Party, Slot } from '../room';
import { fitsSlot } from '../rules';
import { conditionText, isLimited, type Jobs } from '../vacancy';
import { JoinButton } from './join-button';
import type { MemberAction } from './member-dialog';
import { SlotAction } from './slot-action';
import { tagStyle } from './tags';

interface SlotListProps {
  party: Party;
  jobs: Jobs;
  own: OwnCharacter[];
  /** 可以加入的角色。不能加入，或還不知道有哪些角色時為 undefined。 */
  spare: OwnCharacter[] | undefined;
  /** 本人的待審申請。 */
  applications: OwnApplication[];
  /** 本人可以踢出其他隊員。 */
  canKick: boolean;
  /** 本人是隊長，從席位移除自己的其他角色。 */
  canRemove: boolean;
  disabled: boolean;
  onJoin: (slot: Slot, characters: OwnCharacter[]) => void;
  onAction: (action: MemberAction) => void;
}

export function SlotList(props: SlotListProps) {
  const { party, own } = props;
  return (
    <ul aria-label={roomCopy.members} className="grid gap-1.5">
      {party.slots.map((slot) => {
        const mine = own.some(({ id }) => id === slot.member?.character?.id);
        return (
          <li
            key={slot.id}
            className={
              'relative flex min-h-11.5 items-center gap-2.25 rounded-row py-px pr-2.5 pl-3 lg:min-h-15 lg:gap-3 lg:pr-3.5 ' +
              (mine ? 'bg-current-role' : isOpen(slot) ? 'bg-open-slot' : 'bg-surface')
            }
          >
            {mine && (
              <span
                aria-hidden="true"
                className="absolute inset-y-2 left-0 w-0.75 rounded-sm bg-accent"
              />
            )}
            <span className="w-4.25 shrink-0 text-sm font-bold text-muted lg:w-5 lg:font-normal">
              {String(slot.slot_order).padStart(2, '0')}
            </span>
            <SlotContent slot={slot} mine={mine} {...props} />
          </li>
        );
      })}
    </ul>
  );
}

function isOpen({ is_open, member }: Slot) {
  return is_open && !member;
}

function SlotContent({ slot, mine, ...props }: { slot: Slot; mine: boolean } & SlotListProps) {
  if (slot.member) {
    return <Occupant member={slot.member} seat={slot.slot_order} mine={mine} {...props} />;
  }
  if (!slot.is_open) return <span className="text-md text-muted">{copy.closedSlot}</span>;
  return <Vacancy slot={slot} {...props} />;
}

function Occupant({
  member: { member_id, character, role, placeholder_label },
  seat,
  mine,
  jobs,
  canKick,
  canRemove,
  disabled,
  onAction,
}: { member: NonNullable<Slot['member']>; seat: number; mine: boolean } & SlotListProps) {
  const name = character?.name ?? placeholder_label ?? copy.reserved;
  const removable = character && role !== 'LEADER' && (mine ? canRemove : canKick);
  return (
    <>
      <Initial name={name} other={!mine} />
      <span className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-3">
        <span
          className={
            'flex min-w-0 items-center gap-1.5 text-md leading-4.75 font-bold lg:flex-1 lg:font-normal ' +
            (mine ? 'text-accent' : 'text-title')
          }
        >
          <span className="truncate">{name}</span>
          {role === 'LEADER' && (
            <>
              <Crown size={15} aria-hidden="true" className="shrink-0 text-accent" />
              <span className="sr-only">{roomCopy.leader}</span>
            </>
          )}
          {mine && <span className="sr-only">{copy.mine}</span>}
        </span>
        {character && (
          <span className="block text-xs leading-4.25 lg:shrink-0 lg:text-md">
            {roomCopy.level(character.level)} {jobs && catalogName(jobs, character.job_class_id)}
          </span>
        )}
      </span>
      {removable && (
        <SlotAction
          label={roomCopy.toward(mine ? seatCopy.remove : memberCopy.kick, name)}
          look={mine ? 'plain' : 'kick'}
          disabled={disabled}
          onClick={() => {
            onAction(
              mine
                ? { kind: 'remove', seat, character }
                : { kind: 'kick', seat, character, memberId: member_id },
            );
          }}
        >
          {mine ? seatCopy.remove : memberCopy.kick}
        </SlotAction>
      )}
    </>
  );
}

function Vacancy({
  slot,
  party,
  jobs,
  own,
  spare,
  applications,
  disabled,
  onJoin,
  onAction,
}: { slot: Slot } & SlotListProps) {
  const [first, ...rest] = applications.filter(
    ({ preferred_slot_id }) => preferred_slot_id === slot.id,
  );
  const fitting = spare?.filter((character) => fitsSlot(character, slot)) ?? [];
  let note: ReactNode;
  let action: ReactNode;
  if (first) {
    note = <span className="text-notice">{copy.applied}</span>;
    action = (
      <SlotAction
        label={roomCopy.atSlot(memberCopy.withdraw, slot.slot_order)}
        look="plain"
        disabled={disabled}
        onClick={() => {
          onAction({
            kind: 'withdraw',
            seat: slot.slot_order,
            applications: [first, ...rest],
            characters: own.filter(({ id }) =>
              [first, ...rest].some(({ character_id }) => character_id === id),
            ),
          });
        }}
      >
        {memberCopy.withdraw}
      </SlotAction>
    );
  } else if (fitting.length) {
    // 沒有條件的席位誰都能加入，入隊前不必再列出角色。
    if (isLimited(slot) || party.viewer.is_member) {
      note = <span className="text-recruiting">{copy.fits(fitting.map(({ name }) => name))}</span>;
    }
    action = (
      <JoinButton
        applying={party.requires_approval}
        slotOrder={slot.slot_order}
        disabled={disabled}
        onClick={() => {
          onJoin(slot, fitting);
        }}
      />
    );
  } else if (spare?.length) {
    note = <span className="text-muted">{entryCopy.noFit}</span>;
  }
  return (
    <>
      <span className={tagStyle + ' bg-live text-recruiting'}>{joinCopy.open}</span>
      <span className={'min-w-0 flex-1 ' + (slot.note && note ? 'py-1' : '')}>
        <span
          className={
            'block leading-4.75 font-bold text-title lg:text-md lg:font-normal ' +
            (slot.note || note ? 'text-sm' : 'text-md')
          }
        >
          {conditionText(slot, jobs)}
        </span>
        {slot.note && (
          <span className="block text-xs leading-4.25 whitespace-pre-line [overflow-wrap:anywhere]">
            {slot.note}
          </span>
        )}
        {note && <span className="block text-xs leading-4.25">{note}</span>}
      </span>
      {action}
    </>
  );
}
