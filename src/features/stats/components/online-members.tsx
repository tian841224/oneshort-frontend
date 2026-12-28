import { useVirtualizer } from '@tanstack/react-virtual';
import { Search } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { fieldStyle } from '../../../shared/ui/field';
import { Initial } from '../../../shared/ui/initial';
import { ReadError } from '../../../shared/ui/read-error';
import { Select, selectStyle } from '../../../shared/ui/select';
import { catalogName, useJobClasses } from '../../catalog';
import type { OwnCharacter } from '../../identity';
import { membersCopy as copy } from '../copy';
import { useOnlineCharactersEvents } from '../events';
import { useOnlineCharacters, useOnlineCount } from '../queries';
import { type OnlineFields, type OnlineFilters, onlineFilters } from '../rules';

/** 停止輸入多久後才搜尋。 */
const SEARCH_DELAY_MS = 400;
/** 每一列的高度，單位為 px。 */
const ROW_HEIGHT = 48;

/** 線上成員與搜尋條件，填滿外層剩下的高度。 */
export function OnlineMembers({ own }: { own: OwnCharacter[] | undefined }) {
  useOnlineCharactersEvents();
  const id = useId();
  const { data: count = 0 } = useOnlineCount();
  const jobs = useJobClasses();
  const [fields, setFields] = useState<OnlineFields>({ q: '', job: '', min: '', max: '' });
  const [applied, setApplied] = useState(fields);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setApplied(fields);
    }, SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [fields]);
  const filters = onlineFilters(applied);
  const invalid = typeof filters === 'string' ? copy[filters] : undefined;

  function field(name: keyof OnlineFields, label: string) {
    return {
      'aria-label': label,
      value: fields[name],
      onChange: ({ target }: { target: { value: string } }) => {
        setFields({ ...fields, [name]: target.value });
      },
    };
  }
  function level(name: 'min' | 'max', label: string) {
    return (
      <input
        {...field(name, label)}
        inputMode="numeric"
        autoComplete="off"
        placeholder={label}
        aria-invalid={Boolean(invalid)}
        aria-describedby={invalid && id + '-error'}
        className={fieldStyle + ' text-md'}
      />
    );
  }

  return (
    <section
      aria-labelledby={id}
      className="mt-4 flex min-h-0 flex-1 flex-col border-t border-divider pt-4"
    >
      <h2 id={id} className="px-0.5 text-base leading-6 font-bold text-title">
        {copy.title}{' '}
        {count > 0 && (
          <span className="ml-1 text-md font-normal text-recruiting">
            {count.toLocaleString('zh-TW')}
          </span>
        )}
      </h2>
      <div className="mt-3 grid gap-2 px-0.5">
        <div className="relative">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            {...field('q', copy.search)}
            type="search"
            autoComplete="off"
            maxLength={20}
            placeholder={copy.search}
            className={fieldStyle + ' pl-9 text-md'}
          />
        </div>
        <Select>
          <select {...field('job', copy.job)} disabled={!jobs.data} className={selectStyle}>
            <option value="">{copy.allJobs}</option>
            {jobs.data?.map((job) => (
              <option key={job.id} value={job.id}>
                {job.name}
              </option>
            ))}
          </select>
        </Select>
        {jobs.isError && !jobs.data && <ReadError query={jobs} onRetry={() => jobs.refetch()} />}
        <div className="flex items-center gap-2">
          {level('min', copy.min)}
          <span aria-hidden="true">–</span>
          {level('max', copy.max)}
        </div>
      </div>
      {typeof filters === 'string' ? (
        <p id={id + '-error'} role="alert" className="mt-3 px-0.5 text-sm text-danger">
          {invalid}
        </p>
      ) : (
        <MemberList
          // 換條件後從頭顯示。
          key={JSON.stringify(filters)}
          filters={filters}
          own={own}
        />
      )}
    </section>
  );
}

function MemberList({ filters, own }: { filters: OnlineFilters; own: OwnCharacter[] | undefined }) {
  const list = useOnlineCharacters(filters);
  const { data: jobs } = useJobClasses();
  const members = list.data ?? [];
  const box = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- 專案沒有使用 React Compiler，結果也沒有傳給記憶化的元件。
  const virtualizer = useVirtualizer({
    count: members.length,
    getScrollElement: () => box.current,
    getItemKey: (index) => members[index]?.id ?? index,
    estimateSize: () => ROW_HEIGHT,
    overscan: 5,
  });
  const items = virtualizer.getVirtualItems();
  const atEnd = items.at(-1)?.index === members.length - 1;
  const canLoadMore = list.hasNextPage && !list.isFetching && !list.isError;
  const loadMore = useEffectEvent(() => void list.fetchNextPage());
  useEffect(() => {
    if (atEnd && canLoadMore) loadMore();
  }, [atEnd, canLoadMore]);

  const filtered = Object.keys(filters).length > 0;
  return (
    <>
      {list.isError && (
        <ReadError
          query={list}
          onRetry={() => (list.nextPageFailed ? list.fetchNextPage() : list.refetch())}
        />
      )}
      {list.isPending && (
        <div className="mt-3 px-0.5">
          <MembersSkeleton label={copy.loading} rows={5} />
        </div>
      )}
      {list.data?.length === 0 && (
        <p className="mt-3 px-0.5 text-md text-muted">{filtered ? copy.noMatch : copy.empty}</p>
      )}
      {members.length > 0 && (
        <div
          ref={box}
          role="group"
          aria-label={copy.title}
          tabIndex={0}
          className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5"
        >
          <ul className="relative" style={{ height: virtualizer.getTotalSize() }}>
            {items.map(({ key, index, size, start }) => {
              const member = members[index];
              if (!member) return null;
              const { id, name, player_code, job_class_id, level } = member;
              const mine = own?.some((character) => character.id === id) ?? false;
              return (
                <li
                  key={key}
                  aria-setsize={list.hasNextPage ? -1 : members.length}
                  aria-posinset={index + 1}
                  className="absolute inset-x-0 top-0 flex items-center gap-2"
                  style={{ height: size, transform: `translateY(${String(start)}px)` }}
                >
                  <Initial name={name} size="chat" other={!mine} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5 leading-5">
                      <bdi className={'truncate text-md ' + (mine ? 'text-accent' : 'text-title')}>
                        {name}
                      </bdi>
                      {player_code && <bdi className="shrink-0 text-xs">#{player_code}</bdi>}
                    </div>
                    <p className="truncate text-xs leading-4.5">
                      {copy.role(level, catalogName(jobs, job_class_id))}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          {list.hasNextPage && !list.isError && (
            <MembersSkeleton label={copy.loadingMore} rows={2} />
          )}
        </div>
      )}
    </>
  );
}

function MembersSkeleton({ label, rows }: { label: string; rows: number }) {
  return (
    <div aria-busy="true" className="animate-pulse">
      <p className="sr-only">{label}</p>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-2" style={{ height: ROW_HEIGHT }}>
          <div className="size-8.5 shrink-0 rounded-full bg-secondary" />
          <div className="grid flex-1 gap-1.75">
            <div className="h-3 w-3/5 rounded-sm bg-secondary" />
            <div className="h-2.5 w-2/5 rounded-sm bg-secondary" />
          </div>
        </div>
      ))}
    </div>
  );
}
