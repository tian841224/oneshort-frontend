import { Plus, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { FieldError, fieldStyle, hint } from '../../../shared/ui/field';
import { FlashNotice } from '../../../shared/ui/flash-notice';
import { Select, selectStyle } from '../../../shared/ui/select';
import { memberAccount, useIdentityPrompt, useRequestIdentity } from '../../identity';
import type { GuildFilters, JoinMode, MyGuild } from '../api';
import { guildCopy as copy, joinCopy } from '../copy';
import { useJoinResult } from '../events';
import { useGuilds, useMyGuilds } from '../queries';
import { isGuildName } from '../rules';
import { GuildCards, headingStyle, Message, sectionStyle, Unread } from './guild-card';
import { GuildForm } from './guild-form';

type Open = (guildId: string) => void;

export function GuildDirectory({
  onOpen,
  gone,
  onNoticeRead,
}: {
  onOpen: Open;
  gone?: boolean | undefined;
  onNoticeRead: () => void;
}) {
  const { me, openLogin } = useIdentityPrompt();
  const request = useRequestIdentity();
  const online = useOnline();
  const member = memberAccount(me);
  const account = member ?? undefined;
  const joined = useMyGuilds(account);
  useJoinResult(account);
  const [creating, setCreating] = useState<string>();
  const [created, setCreated] = useState<string>();
  if (creating && member !== undefined && creating !== account) setCreating(undefined);
  const mine = account && joined.isFetchedAfterMount && joined.isSuccess ? joined.data : undefined;
  const first = mine?.find((guild) => guild.id === created);
  const unread = member === undefined ? me : account && !mine ? joined : null;
  return (
    <div className="relative">
      <div className="sticky top-0 z-10 h-0">
        <FlashNotice
          className="inset-x-0 -top-1.5 mx-auto w-72.5 max-w-full text-md lg:-top-5"
          text={gone ? copy.gone : undefined}
          onEnd={onNoticeRead}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <h2 className={headingStyle}>{copy.title}</h2>
        <Button
          aria-haspopup="dialog"
          disabled={!online || me.isError || me.failureCount > 0}
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            request((current) => {
              if (current.account.kind === 'MEMBER') setCreating(current.account.id);
              else openLogin({ source: null, intent: 'register' });
            });
          }}
        >
          <Plus aria-hidden="true" />
          {copy.create}
        </Button>
      </div>
      {unread && (
        <div className="mt-4">
          <Unread query={unread} />
        </div>
      )}
      {mine && mine.length > 0 && (
        <section className="mt-4 lg:mt-6">
          <h3 className={sectionStyle + ' mb-3'}>
            {copy.joined}{' '}
            <span className="ml-1 text-md font-bold text-accent lg:text-base">{mine.length}</span>
          </h3>
          <GuildCards
            label={copy.joined}
            guilds={first ? [first, ...mine.filter((guild) => guild !== first)] : mine}
            onOpen={onOpen}
          />
        </section>
      )}
      <Explore mine={mine} blocked={!!unread} onOpen={onOpen} />
      {creating && (
        <GuildForm
          accountId={creating}
          disabled={!online || !!unread}
          recovery={unread && <Unread query={unread} />}
          onClose={() => {
            setCreating(undefined);
          }}
          onCreated={(id) => {
            setCreated(id);
            setCreating(undefined);
          }}
        />
      )}
    </div>
  );
}

function Explore({
  mine,
  blocked,
  onOpen,
}: {
  mine: MyGuild[] | undefined;
  blocked: boolean;
  onOpen: Open;
}) {
  const id = useId();
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const [mode, setMode] = useState<JoinMode | ''>('');
  const name = search.trim();
  const error = name && !isGuildName(name) ? copy.searchLimit : undefined;
  useEffect(() => {
    if (error || name === applied) return;
    const timer = window.setTimeout(() => {
      setApplied(name);
    }, 400);
    return () => {
      window.clearTimeout(timer);
    };
  }, [name, error, applied]);
  const filters: GuildFilters = {
    ...(applied && { q: applied }),
    ...(mode && { join_mode: mode }),
  };
  function clear() {
    setSearch('');
    setApplied('');
    setMode('');
  }
  return (
    <section className="mt-5 lg:mt-8">
      <h3 className={sectionStyle}>{copy.explore}</h3>
      <div className="mt-3 mb-3.5 flex gap-2.5 lg:gap-3">
        <div className="relative min-w-0 flex-1">
          <Search
            size={17}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            {...hint(id, error)}
            className={fieldStyle + ' pl-9 text-md'}
            autoComplete="off"
            value={search}
            placeholder={copy.search}
            aria-label={copy.search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </div>
        <Select>
          <select
            className={selectStyle + ' lg:min-w-35'}
            aria-label={copy.mode}
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as JoinMode | '');
            }}
          >
            <option value="">{copy.allModes}</option>
            {Object.entries(joinCopy).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Select>
      </div>
      {error ? (
        <FieldError id={id}>{error}</FieldError>
      ) : (
        <Results filters={filters} mine={mine} blocked={blocked} onOpen={onOpen} onClear={clear} />
      )}
    </section>
  );
}

function Results({
  filters,
  mine,
  blocked,
  onOpen,
  onClear,
}: {
  filters: GuildFilters;
  mine: MyGuild[] | undefined;
  blocked: boolean;
  onOpen: Open;
  onClear: () => void;
}) {
  const list = useGuilds(filters);
  if (blocked) return null;
  if (!list.data) return <Unread query={list} />;
  const excluded = new Set(mine?.map((guild) => guild.id));
  const guilds = list.data.filter(({ id }) => {
    if (excluded.has(id)) return false;
    excluded.add(id);
    return true;
  });
  if (!guilds.length && !list.hasNextPage && !list.isError) {
    return filters.q || filters.join_mode ? (
      <Message text={copy.noMatch}>
        <Button variant="secondary" onClick={onClear}>
          {copy.clear}
        </Button>
      </Message>
    ) : (
      <Message text={copy.empty} />
    );
  }
  return (
    <>
      <GuildCards
        key={JSON.stringify(filters)}
        guilds={guilds}
        label={copy.explore}
        onOpen={onOpen}
        hasMore={list.hasNextPage}
        onMore={
          list.hasNextPage && !list.isFetching && !list.isError
            ? () => void list.fetchNextPage()
            : undefined
        }
      />
      {list.isFetchingNextPage && (
        <p role="status" className="py-4 text-center text-md text-muted">
          {copy.loading}
        </p>
      )}
      {list.isError && !list.isFetchingNextPage && (
        <div className="mt-3">
          <Unread query={list} onRetry={list.nextPageFailed ? list.fetchNextPage : list.refetch} />
        </div>
      )}
    </>
  );
}
