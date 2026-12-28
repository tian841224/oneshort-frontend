import { Clock } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Initial } from '../../../shared/ui/initial';
import { joinCopy, roomCopy as copy } from '../copy';
import { departure, type JoinMethod, joinMethod, type Room } from '../room';
import { RoomThumbnail } from './room-thumbnail';
import { MethodTag } from './tags';

const methodColors: Record<JoinMethod, string> = {
  open: 'text-recruiting',
  password: 'text-accent',
  approval: 'text-accent',
  full: 'text-muted',
  hidden: 'text-title',
};

function Occupancy({ room, full }: { room: Room; full: boolean }) {
  return (
    <span aria-hidden="true" className="hidden gap-1 xl:flex">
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
  selected = false,
  ...props
}: { room: Room; selected?: boolean } & ComponentProps<'button'>) {
  const joining = joinMethod(room);
  const full = joining === 'full';
  // 只有本人在隊的房間才看得到隱藏中的。
  const method = room.status === 'HIDDEN' ? 'hidden' : joining;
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
        <span className="flex min-w-0 text-xs lg:text-md">
          <span className="truncate">{room.target_name}</span>
          <span className="shrink-0 whitespace-pre lg:hidden">{' · ' + time}</span>
        </span>
        {room.leader && (
          <span className="hidden min-w-0 items-center gap-1.75 text-sm text-muted lg:flex">
            <Initial name={room.leader.name} size="mini" other />
            <span className="truncate">{room.leader.name}</span>
          </span>
        )}
      </span>
      <span className="flex h-17 shrink-0 flex-col items-end justify-between lg:h-20">
        <span
          className={
            'hidden items-center gap-1.5 text-md lg:flex ' +
            (room.scheduled_at ? '' : 'text-recruiting')
          }
        >
          <Clock size={15} aria-hidden="true" />
          {time}
        </span>
        <span className="flex items-center gap-3 lg:order-last">
          <Occupancy room={room} full={full} />
          <span
            className={
              'text-md font-bold lg:text-prominent lg:font-normal ' +
              (full ? 'text-muted' : 'text-title')
            }
          >
            {copy.count(room.member_count, room.slot_count)}
          </span>
        </span>
        {room.channel !== null && (
          <span className="text-sm font-bold text-notice lg:text-md">
            {copy.channel(room.channel)}
          </span>
        )}
        <span className={'text-xs font-bold lg:hidden ' + methodColors[method]}>
          {joinCopy[method]}
        </span>
      </span>
    </button>
  );
}
