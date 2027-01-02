import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { formatTime } from '../../../shared/time/schedule';
import { addDays, formatWeekday, taipeiDay, weekOf } from '../../../shared/time/week';
import { ReadError } from '../../../shared/ui/read-error';
import { WeekCalendar } from '../../../shared/ui/week-calendar';
import { useJobClasses } from '../../catalog';
import { useOwnCharacters } from '../../identity';
import { RoomThumbnail, useEnterParty } from '../../party';
import type { GuildSchedule } from '../api';
import { guildCopy as copy } from '../copy';
import { useGuildCalendar } from '../queries';
import { Message, sectionStyle, Unread } from './guild-card';

/** 本人在這個公會的 BOSS 預約，範圍是今天到下週日。account 為 null 時暫時收起，保留選取的日期。 */
export function GuildCalendar({
  guildId,
  account,
  joinedAt,
  blocked,
}: {
  guildId: string;
  account: string | null;
  joinedAt: string;
  blocked: boolean;
}) {
  const query = useGuildCalendar(guildId, account, joinedAt);
  const enter = useEnterParty();
  const [chosen, choose] = useState<{ week: string; day?: string }>();
  if (!account) return null;
  const title = <h3 className={sectionStyle}>{copy.calendar}</h3>;
  if (!query.data || !query.isFetchedAfterMount || query.isError)
    return (
      <section>
        {title}
        {query.isError ? (
          <ReadError query={query} onRetry={query.refetch} />
        ) : (
          <div className="mt-3">
            <Unread query={query} />
          </div>
        )}
      </section>
    );

  // 以讀取的時間決定今天，和後端回傳的範圍一致。
  const today = taipeiDay(new Date(query.dataUpdatedAt).toISOString());
  const thisWeek = weekOf(today);
  const nextWeek = weekOf(addDays(today, 7));
  const days = new Map<string, GuildSchedule[]>();
  for (const item of query.data) {
    const day = taipeiDay(item.scheduled_at);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  const booked = (week: string[]) => week.filter((day) => days.has(day));
  // 重讀後可能已經換週，不在範圍內的選擇改回預設。
  const picked = [thisWeek, nextWeek].find(([monday]) => monday === chosen?.week);
  const week =
    picked ?? (!booked(thisWeek).length && booked(nextWeek).length ? nextWeek : thisWeek);
  const [monday = today] = week;
  const selected = picked && chosen?.day && chosen.day >= today ? chosen.day : undefined;
  const shown = booked(selected ? [selected] : week);
  const label = week === nextWeek ? copy.nextWeek : copy.thisWeek;
  const turn = ([other = today]: string[]) => {
    choose({ week: other });
  };
  return (
    <section>
      {title}
      <p className="mt-1 mb-3 text-sm text-muted lg:text-md">{copy.schedule}</p>
      <WeekCalendar
        day={monday}
        label={label}
        today={today}
        marked={new Set(days.keys())}
        selected={selected}
        onSelect={(day) => {
          choose(day === selected ? { week: monday } : { week: monday, day });
        }}
        onPrevious={
          week === nextWeek
            ? () => {
                turn(thisWeek);
              }
            : undefined
        }
        onNext={
          week === thisWeek
            ? () => {
                turn(nextWeek);
              }
            : undefined
        }
      />
      {shown.length ? (
        shown.map((day) => {
          const heading = (day === today ? copy.today : '') + formatWeekday(day);
          return (
            <div key={day} className="mt-5 lg:mt-6">
              <h4 className="text-base font-bold text-title">{heading}</h4>
              <ul aria-label={heading} className="mt-2 grid gap-2.5 lg:gap-3">
                {days.get(day)?.map((item) => (
                  <li key={item.party_id + ':' + item.character_id}>
                    <BookingCard
                      item={item}
                      disabled={blocked}
                      onClick={() => {
                        enter(item.party_id);
                      }}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      ) : (
        <div className="mt-5 lg:mt-6">
          <Message
            icon={CalendarDays}
            text={selected ? copy.noScheduleOnDay : copy.noSchedule(label)}
          />
        </div>
      )}
    </section>
  );
}

function BookingCard({
  item,
  disabled,
  onClick,
}: {
  item: GuildSchedule;
  disabled: boolean;
  onClick: () => void;
}) {
  const own = useOwnCharacters();
  const { data: jobs } = useJobClasses();
  // 契約只有角色編號與名稱。讀不到職業時省略，不以編號代替。
  const role = own?.find(({ id }) => id === item.character_id);
  const job = role && jobs?.find(({ id }) => id === role.job_class_id)?.name;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-19.5 w-full items-center gap-3 rounded-lg bg-surface py-3 pr-4 pl-2.5 text-left lg:min-h-23 lg:gap-4.5 lg:pr-5.25 lg:pl-3"
    >
      <RoomThumbnail type="BOSS" className="h-11.5 w-13.25 shrink-0 [&_svg]:size-6" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <bdi className="text-lg font-bold text-title [overflow-wrap:anywhere] lg:text-[18px] lg:font-normal">
          {item.target_name}
        </bdi>
        <span className="text-sm [overflow-wrap:anywhere] lg:text-md">
          <bdi>{item.character_name}</bdi>
          {job && ' · ' + job}
        </span>
      </span>
      <span className="shrink-0 text-base font-bold text-accent lg:text-[18px]">
        {formatTime(item.scheduled_at)}
      </span>
    </button>
  );
}
