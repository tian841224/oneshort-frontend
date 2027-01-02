import { Crown, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { guildText } from '../../../shared/text';
import { Initial } from '../../../shared/ui/initial';
import type { GuildDetail } from '../api';
import { guildCopy as copy, joinLabel, roleLabel } from '../copy';
import { guildIcon } from '../icons';
import { sectionStyle } from './guild-card';

export type GuildPage = 'home' | keyof typeof copy.tabs;

export interface GuildPageProps {
  guildId: string;
  links: Record<keyof typeof copy.tabs, ReactNode>;
  onGone: () => void;
  onReturn: () => void;
}

export function GuildProfile({
  guild,
  links,
}: Pick<GuildPageProps, 'links'> & { guild: GuildDetail }) {
  return (
    <>
      <div className="flex items-center gap-2.5 lg:gap-4">
        <img
          referrerPolicy="no-referrer"
          alt=""
          className="size-11 shrink-0 object-contain lg:size-16"
          src={guildIcon(guild.icon_version).src}
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-prominent font-bold text-title [overflow-wrap:anywhere] lg:text-xl">
            <bdi>{guild.name}</bdi>
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm lg:mt-1.5 lg:gap-3 lg:text-md">
            <span className="flex items-center gap-1.5">
              <Users size={16} aria-hidden="true" />
              {copy.members(guild.member_count)}
            </span>
            <span className="border-l border-divider pl-2 text-accent lg:pl-3">
              {joinLabel(guild.join_mode)}
            </span>
          </div>
        </div>
      </div>
      {guild.my_role && (
        <nav
          aria-label={copy.navigation}
          className="mt-3 mb-4 grid auto-cols-fr grid-flow-col border-b border-divider lg:mt-5 lg:mb-6 lg:flex lg:gap-3"
        >
          {links.intro}
          {links.announcements}
          {links.parties}
          {links.calendar}
          {links.members}
          {guild.my_role === 'LEADER' && links.settings}
        </nav>
      )}
    </>
  );
}

export function GuildIntro({
  guild,
  account,
}: {
  guild: GuildDetail;
  account: string | null | undefined;
}) {
  const description = guildText(guild.description_html);
  const officers = guild.officers
    .filter((member) => member.role === 'LEADER' || member.role === 'OFFICER')
    .sort((a, b) => Number(b.role === 'LEADER') - Number(a.role === 'LEADER'));
  return (
    <>
      <section className={guild.my_role ? undefined : 'mt-6 lg:mt-8'}>
        <h3 className={sectionStyle}>{copy.description}</h3>
        <p className="mt-3 rounded-lg bg-surface px-4 py-4 text-md leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] lg:px-5 lg:text-lg lg:leading-7">
          {description || copy.noDescription}
        </p>
      </section>
      <section className="mt-6 lg:mt-8">
        <h3 className={sectionStyle}>{copy.officers}</h3>
        <ul className="mt-3 grid gap-2.5 lg:gap-3" aria-label={copy.officers}>
          {officers.map(({ account_id, display_name, player_code, role }) => {
            const self = account === account_id;
            const name = display_name ?? copy.unknownName;
            const leader = role === 'LEADER';
            return (
              <li
                key={account_id}
                className={
                  'flex items-center gap-3 rounded-lg border-l-4 py-3 pr-4 pl-2.5 lg:gap-4 lg:py-4 lg:pr-5 lg:pl-4 ' +
                  (self ? 'border-accent bg-selected' : 'border-transparent bg-surface')
                }
              >
                <Initial name={name} size="list" other={!self} />
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                  <bdi className="text-lg font-bold text-title [overflow-wrap:anywhere] lg:text-base">
                    {name}
                  </bdi>
                  {player_code && <bdi className="text-sm lg:text-md">#{player_code}</bdi>}
                </span>
                <span
                  className={
                    'flex shrink-0 items-center gap-1.5 text-md font-bold lg:text-lg ' +
                    (leader ? 'text-accent' : 'text-body')
                  }
                >
                  {leader && <Crown size={18} aria-hidden="true" />}
                  {roleLabel(role)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
