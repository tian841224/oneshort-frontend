import { ChevronRight, Crown, X } from 'lucide-react';
import { type ComponentProps, useLayoutEffect, useRef } from 'react';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { catalogName } from '../../catalog';
import type { OwnCharacter } from '../../identity';
import { Initial } from '../../../shared/ui/initial';
import { entryCopy, joinCopy, roomCopy as copy } from '../copy';
import { departure, joinMethod, type Room } from '../room';
import { fitsSlot } from '../rules';
import { conditionText, isLimited, type Jobs } from '../vacancy';
import { JoinButton } from './join-button';
import { RoomThumbnail } from './room-thumbnail';

export function RoomPreview({
  room,
  jobs,
  characters,
  desktop,
  entered,
  sending,
  seconds,
  disabled,
  error,
  onEnter,
  onJoin,
  onClose,
  ...props
}: {
  room: Room;
  jobs: Jobs;
  /** 本人可以加入的角色，未登入時沒有。 */
  characters: OwnCharacter[];
  desktop: boolean;
  /** 以鍵盤進入的次數。每次增加，焦點都移到標題。 */
  entered: number | undefined;
  /** 正在送出這間房的操作。 */
  sending: boolean;
  /** 距離可以再送出的秒數。 */
  seconds: number;
  disabled: boolean;
  error: string | undefined;
  onEnter: () => void;
  onJoin: (slotOrder: number) => void;
  onClose: () => void;
} & ComponentProps<'section'>) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (entered) heading.current?.focus();
  }, [entered]);
  const method = joinMethod(room);
  const full = method === 'full';
  // 房主的其他角色不受條件限制，也不用申請。
  const leading = characters.some(({ id }) => id === room.leader?.id);
  // 列表只有隊長的角色編號，其他隊員以玩家代碼比對。
  const codes = room.preview?.members.flatMap(({ player_code }) => player_code ?? []) ?? [];
  const spare = characters.filter(
    ({ id, player_code }) =>
      id !== room.leader?.id && (player_code === null || !codes.includes(player_code)),
  );
  return (
    // 可以聚焦，點選文字時焦點才會留在預覽內。
    <section
      aria-label={copy.detail}
      tabIndex={-1}
      className="flex flex-col outline-none"
      {...props}
    >
      <div className="flex items-center justify-between">
        <h2
          ref={heading}
          tabIndex={-1}
          className="text-xl font-bold text-title outline-none lg:font-normal"
        >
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
          <p className="mt-2 text-sm">
            {departure(room, copy.departNow)} · {full ? copy.full : joinCopy[method]}
            {room.channel !== null && (
              <>
                {' · '}
                <span className="font-bold text-notice lg:font-normal">
                  {copy.channel(room.channel)}
                </span>
              </>
            )}
          </p>
        </div>
      </div>
      {room.preview && (
        <>
          <div className="mt-5.5 flex items-center justify-between lg:mt-7.5">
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
            {room.preview.vacancies.map((vacancy) => (
              <li key={vacancy.slot_order} className="flex items-center gap-3 px-px">
                <span
                  aria-hidden="true"
                  className="size-8 shrink-0 rounded-full border-[1.5px] border-dashed border-recruiting"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-5 font-bold text-recruiting lg:font-normal">
                    {copy.vacancy}
                  </span>
                  <span
                    className={
                      'block text-sm leading-4.5 ' + (isLimited(vacancy) ? 'text-accent' : '')
                    }
                  >
                    {conditionText(vacancy, jobs)}
                  </span>
                </span>
                {spare.some((character) => leading || fitsSlot(character, vacancy)) && (
                  <JoinButton
                    applying={room.requires_approval && !leading}
                    slotOrder={vacancy.slot_order}
                    disabled={disabled}
                    onClick={() => {
                      onJoin(vacancy.slot_order);
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-auto grid gap-3 pt-6 lg:pb-2">
        {error && (
          <p role="alert" className="text-md text-notice">
            {error}
          </p>
        )}
        <Button disabled={disabled} onClick={onEnter}>
          {sending ? entryCopy.sending : seconds ? commonCopy.retryIn(seconds) : copy.enter}
        </Button>
      </div>
    </section>
  );
}
