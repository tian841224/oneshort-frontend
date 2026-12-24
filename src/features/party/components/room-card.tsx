import { Clock } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Initial } from '../../../shared/ui/initial';
import { joinCopy, roomCopy as copy } from '../copy';
import { departure, joinMethod, type Room } from '../room';
import { RoomThumbnail } from './room-thumbnail';
import { MethodTag } from './tags';

const methodColors = {
  open: 'text-recruiting',
  password: 'text-accent',
  approval: 'text-accent',
  full: 'text-muted',
};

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
  selected,
  ...props
}: { room: Room; selected: boolean } & ComponentProps<'button'>) {
  const method = joinMethod(room);
  const full = method === 'full';
  const time = departure(room);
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
          <span className="hidden shrink-0 lg:flex">
            <MethodTag method={method} />
          </span>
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
        {room.leader && (
          <span className="hidden min-w-0 items-center gap-1.75 text-sm text-muted lg:flex">
            <Initial name={room.leader.name} size="mini" other />
            <span className="truncate">{room.leader.name}</span>
          </span>
        )}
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
        <span className={'text-xs font-bold lg:hidden ' + methodColors[method]}>
          {joinCopy[method]}
        </span>
        <Occupancy room={room} full={full} />
      </span>
    </button>
  );
}

function Dot() {
  return <span className="whitespace-pre lg:hidden">{' · '}</span>;
}
