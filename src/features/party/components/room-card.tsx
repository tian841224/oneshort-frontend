import { Clock } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Initial } from '../../../shared/ui/initial';
import { joinCopy, roomCopy as copy } from '../copy';
import { departure, joinMethod, type Room } from '../room';
import { groupVacancies, type Jobs, vacancySummary } from '../vacancy';
import { RoomThumbnail } from './room-thumbnail';

const methodColors = {
  open: 'text-recruiting lg:bg-live',
  password: 'text-accent lg:bg-selected',
  approval: 'text-accent lg:bg-selected',
  full: 'text-muted lg:bg-secondary lg:text-body',
};

function Vacancies({ room, jobs }: { room: Room; jobs: Jobs }) {
  if (!room.preview) return null;
  const groups = groupVacancies(room.preview.vacancies);
  if (!groups.length) {
    return (
      <span className="truncate text-muted">
        {joinMethod(room) === 'full' ? copy.fullSummary : copy.noVacancy}
      </span>
    );
  }
  const limited = groups.some(
    ({ jobs: ids, min, max }) => ids.length > 0 || min !== null || max !== null,
  );
  return (
    <span className={'truncate ' + (limited ? 'text-accent' : '')}>
      {vacancySummary(groups, jobs)}
    </span>
  );
}

function Occupancy({ room, full }: { room: Room; full: boolean }) {
  return (
    <span aria-hidden="true" className="hidden gap-1 lg:flex">
      {Array.from({ length: room.slot_count }, (_, index) => (
        <span
          key={index}
          className={
            'h-1.5 w-3 rounded-full ' +
            (full ? 'bg-muted' : index < room.member_count ? 'bg-accent' : 'bg-divider')
          }
        />
      ))}
    </span>
  );
}

export function RoomCard({
  room,
  jobs,
  selected,
  ...props
}: { room: Room; jobs: Jobs; selected: boolean } & ComponentProps<'button'>) {
  const method = joinMethod(room);
  const full = method === 'full';
  const time = departure(room);
  const label = (visibility: string) => (
    <span className={`shrink-0 text-xs ${methodColors[method]} ${visibility}`}>
      {joinCopy[method]}
    </span>
  );
  return (
    <button
      type="button"
      data-selected={selected}
      className="flex size-full items-center gap-2.75 rounded-lg bg-surface pr-3 pl-2.25 text-left text-body outline-accent data-[selected=true]:bg-selected data-[selected=true]:outline-2 lg:gap-4.5 lg:pr-5.25 lg:pl-3"
      {...props}
    >
      <RoomThumbnail type={room.type} className="h-17 w-19.5 shrink-0 lg:h-21 lg:w-30" />
      <span className="flex h-17 min-w-0 flex-1 flex-col justify-between lg:h-20">
        <span className="flex min-w-0 items-center gap-3.5">
          <span className="truncate text-lg font-bold text-title lg:text-[18px] lg:font-normal">
            {room.title}
          </span>
          {label('hidden rounded-sm px-2 py-0.75 lg:block')}
        </span>
        <span className="flex min-w-0 items-center text-xs lg:gap-4 lg:text-md">
          <span className="truncate">{room.target_name}</span>
          <span
            className={
              'flex shrink-0 items-center lg:gap-1.5 ' +
              (room.scheduled_at ? '' : 'lg:text-recruiting')
            }
          >
            <Clock size={15} aria-hidden="true" className="hidden lg:block" />
            <Dot />
            {time}
          </span>
          {room.channel !== null && (
            <span className="shrink-0 lg:ml-3 lg:text-recruiting">
              <Dot />
              {copy.channel(room.channel)}
            </span>
          )}
        </span>
        <span className="flex min-w-0 items-center text-xs font-bold lg:text-sm lg:font-normal">
          {room.leader && (
            <span className="hidden w-32.5 shrink-0 items-center gap-1.75 pr-3 text-muted lg:flex">
              <Initial name={room.leader.name} size="mini" other />
              <span className="truncate">{room.leader.name}</span>
            </span>
          )}
          <Vacancies room={room} jobs={jobs} />
        </span>
      </span>
      <span className="flex h-17 shrink-0 flex-col items-end justify-between lg:h-auto lg:gap-3">
        <span
          className={
            'text-md font-bold lg:text-prominent lg:font-normal ' +
            (full ? 'text-muted' : 'text-title')
          }
        >
          {copy.count(room.member_count, room.slot_count)}
        </span>
        {label('font-bold lg:hidden')}
        <Occupancy room={room} full={full} />
      </span>
    </button>
  );
}

function Dot() {
  return <span className="whitespace-pre lg:hidden">{' · '}</span>;
}
