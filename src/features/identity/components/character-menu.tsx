import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { SettingsDialog } from '../../../shared/ui/theme-settings';
import { catalogName, useJobClasses } from '../../catalog';
import { guestCopy, identityCopy as copy } from '../copy';

type Me = components['schemas']['IdentityMeResponse'];
const row =
  'flex w-full min-h-11.5 items-center justify-between gap-2 rounded-md px-3 font-bold text-title enabled:hover:bg-secondary disabled:text-muted';

export function Initial({
  name,
  size = 'trigger',
}: {
  name: string;
  size?: 'trigger' | 'profile' | 'list';
}) {
  return (
    <span
      aria-hidden="true"
      className={
        'grid shrink-0 place-items-center rounded-full bg-badge font-bold text-badge-text ' +
        (size === 'list'
          ? 'size-10 text-prominent'
          : size === 'profile'
            ? 'size-9 text-lg'
            : 'size-7.5 text-sm')
      }
    >
      {Array.from(name)[0]}
    </span>
  );
}

function Profile({
  character,
  guest,
}: {
  character: NonNullable<Me['character']>;
  guest: boolean;
}) {
  const jobs = useJobClasses();
  return (
    <div className="flex min-h-15 items-center gap-3 rounded-row bg-current-role px-2.5 py-2">
      <Initial name={character.name} size="profile" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 leading-5.5">
          <bdi className="wrap-anywhere text-lg leading-5.5 font-bold text-title">
            {character.name}
          </bdi>
          {character.player_code && (
            <bdi className="text-xs leading-5.5">#{character.player_code}</bdi>
          )}
        </div>
        <span className="mt-px block text-xs leading-5 text-muted">
          {catalogName(jobs.data, character.job_class_id)} · Lv. {character.level}
        </span>
      </div>
      <span className="rounded-full bg-badge px-3 text-xs leading-6.5 font-bold text-badge-text">
        {guest ? copy.guestLabel : copy.current}
      </span>
    </div>
  );
}

function Upcoming({ label }: { label: string }) {
  return (
    <button type="button" className={row} disabled>
      {label}
      <span className="text-xs font-normal">{copy.unavailable}</span>
    </button>
  );
}

export function CharacterMenu({
  me,
  onMembership,
  onCharacters,
}: {
  me: Me;
  onMembership: () => void;
  onCharacters: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const guest = me.account.kind === 'GUEST';
  const kind = guest ? copy.guestLabel : copy.member;
  const { character } = me;

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  function dismiss() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <div
        ref={root}
        className="relative min-w-0 text-md"
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') dismiss();
        }}
      >
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          className={
            'flex min-h-11 max-w-full items-center gap-1.75 rounded-full border border-divider bg-menu py-0.5 pr-2 pl-1.75 font-bold text-title hover:border-primary aria-expanded:border-menu-outline aria-expanded:bg-menu-open ' +
            (character?.player_code ? 'w-42.5' : character ? 'w-33.5' : 'w-25.5')
          }
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            setOpen(!open);
          }}
        >
          {character && <Initial name={character.name} />}
          {character && <span className="sr-only">{kind}</span>}
          {character?.player_code ? (
            <span className="min-w-0 flex-1 text-center">
              <bdi className="block truncate leading-5">{character.name}</bdi>
              <bdi className="block text-xs leading-4.5 font-normal text-body">
                #{character.player_code}
              </bdi>
            </span>
          ) : (
            <bdi className="min-w-0 flex-1 truncate text-lg">{character?.name ?? kind}</bdi>
          )}
          <ChevronDown
            aria-hidden="true"
            size={14}
            className={open ? 'rotate-180 text-tab' : 'text-muted'}
          />
        </button>
        {open && (
          <div
            id={id}
            className="absolute top-full right-0 z-20 mt-3 max-h-[calc(100dvh-var(--topbar-height)-var(--safe-top)-var(--safe-bottom)-1rem)] w-70 max-w-[calc(100vw-2rem-var(--safe-left)-var(--safe-right))] overflow-auto overscroll-contain rounded-xl border border-menu-border bg-menu px-2.25 pt-2.75 pb-3 shadow-lg"
          >
            {character ? (
              <Profile character={character} guest={guest} />
            ) : (
              <p className="px-2.5 py-3 leading-5 font-bold text-muted">{copy.noCharacter}</p>
            )}
            <div className="mx-1.5 mt-2.5 mb-1.5 border-t border-divider" />
            <button
              type="button"
              className={row}
              aria-haspopup="dialog"
              onClick={() => {
                dismiss();
                if (guest) onMembership();
                else onCharacters();
              }}
            >
              {guest ? (
                <span className="text-tab">{copy.membership}</span>
              ) : character ? (
                copy.characters
              ) : (
                guestCopy.title
              )}
              <ChevronRight aria-hidden="true" size={14} className="text-muted" />
            </button>
            <button
              type="button"
              className={row}
              aria-haspopup="dialog"
              onClick={() => {
                dismiss();
                setSettings(true);
              }}
            >
              {copy.settings}
              <ChevronRight aria-hidden="true" size={14} className="text-muted" />
            </button>
            {!guest && <Upcoming label={copy.link} />}
            <div className="mx-1.5 my-1.5 border-t border-divider" />
            <Upcoming label={guest ? copy.exitGuest : copy.logout} />
          </div>
        )}
      </div>
      {settings && (
        <SettingsDialog
          onClose={() => {
            setSettings(false);
          }}
        />
      )}
    </>
  );
}
