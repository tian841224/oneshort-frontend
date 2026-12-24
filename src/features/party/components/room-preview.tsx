import { ChevronRight, Crown, X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { catalogName } from '../../catalog';
import { Initial } from '../../../shared/ui/initial';
import { joinCopy, roomCopy as copy } from '../copy';
import { departure, joinMethod, type Room } from '../room';
import { groupVacancies, type Jobs, jobText, levelText, slotText } from '../vacancy';
import { RoomThumbnail } from './room-thumbnail';

export function RoomPreview({
  room,
  jobs,
  desktop,
  onClose,
  ...props
}: { room: Room; jobs: Jobs; desktop: boolean; onClose: () => void } & ComponentProps<'section'>) {
  const method = joinMethod(room);
  const full = method === 'full';
  const vacancies = room.preview?.vacancies ?? [];
  const facts = [
    departure(room, copy.departNow),
    full ? copy.full : joinCopy[method],
    room.channel !== null && copy.channel(room.channel),
  ];
  return (
    // 可以聚焦，點選文字時焦點才會留在預覽內。
    <section aria-label={copy.detail} tabIndex={-1} className="outline-none" {...props}>
      <div className="flex items-center justify-between">
        <h2 tabIndex={-1} className="text-xl font-bold text-title outline-none lg:font-normal">
          {copy.detail}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="-mr-3 flex min-h-11 items-center gap-1 px-3 text-md font-bold text-accent lg:font-normal"
        >
          {desktop ? copy.collapse : copy.back}
          {desktop ? (
            <X size={16} aria-hidden="true" />
          ) : (
            <ChevronRight size={16} aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="mt-3 flex items-center gap-3.5">
        <RoomThumbnail type={room.type} className="h-16.5 w-21 shrink-0" />
        <div className="min-w-0">
          <h3 className="text-prominent font-bold text-title [overflow-wrap:anywhere] lg:font-normal">
            {room.title}
          </h3>
          <p className="mt-2 text-sm">{facts.filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {room.preview && (
        <>
          <div className="mt-5.5 flex items-center justify-between lg:mt-7.5">
            <h3 className="font-bold text-title lg:font-normal">{copy.requirements}</h3>
            <span
              className={
                'text-sm font-bold lg:font-normal ' +
                (vacancies.length ? 'text-recruiting' : 'text-muted')
              }
            >
              {copy.shortage(room.preview.vacancy_count)}
            </span>
          </div>
          <ul className="mt-2 rounded-entry bg-selected px-3.5 py-1">
            {groupVacancies(vacancies).map(({ slots, jobs: ids, min, max }) => (
              <li key={slots[0]} className="flex items-baseline gap-3 py-2.5">
                <span className="min-w-17 shrink-0 text-sm">{slotText(slots)}</span>
                <span className="flex-1 text-lg font-bold text-accent lg:font-normal">
                  {jobText(ids, jobs)}
                </span>
                <span className="shrink-0 text-md font-bold text-title lg:font-normal">
                  {levelText(min, max)}
                </span>
              </li>
            ))}
            {!vacancies.length && (
              <li className="flex items-baseline justify-between py-2.5 text-sm">
                <span>{full && copy.full}</span>
                <span className="text-md font-bold text-title lg:font-normal">
                  {copy.noVacancy}
                </span>
              </li>
            )}
          </ul>
          <div className="mt-5.5 flex items-center justify-between lg:mt-11">
            <h3 className="font-bold text-title lg:font-normal">{copy.members}</h3>
            <span className="text-lg font-bold text-accent lg:font-normal">
              {copy.count(room.member_count, room.slot_count)}
            </span>
          </div>
          <ul className="mt-2.5 grid gap-3.25 lg:mt-6 lg:gap-6.25">
            {room.preview.members.map((member) => (
              <li key={member.slot_order} className="flex items-center gap-3 px-px">
                <Initial name={member.name} size="member" other={!member.is_leader} />
                <span className="flex min-w-0 flex-1 items-center gap-1.5 text-lg font-bold text-title lg:font-normal">
                  <span className="truncate">{member.name}</span>
                  {member.is_leader && (
                    <>
                      <Crown size={16} aria-hidden="true" className="shrink-0 text-accent" />
                      <span className="sr-only">{copy.leader}</span>
                    </>
                  )}
                </span>
                <span className="shrink-0 text-md font-bold lg:font-normal">
                  {copy.level(member.level)} {jobs && catalogName(jobs, member.job_class_id)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
