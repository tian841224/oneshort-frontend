import { useId, type ReactNode, type SyntheticEvent } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { errorMessage } from '../../../shared/api';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { catalogName, useJobClasses } from '../../catalog';
import { guestCopy, identityCopy as copy } from '../copy';
import type { useIdentityFlow } from '../hooks/use-identity-flow';
import { useMemberFields } from '../hooks/use-member-fields';
import { useRetrySeconds } from '../hooks/use-retry-seconds';
import { retryDeadline, useCharacters, useCreateCharacter } from '../queries';
import { Initial } from './character-menu';
import { MemberFields } from './profile-fields';

type Flow = ReturnType<typeof useIdentityFlow>;
type Character = components['schemas']['IdentityCharacterResponse'];

export function CreateCharacterDialog({
  flow,
  account,
  children,
}: {
  flow: Flow;
  account: string;
  children: ReactNode;
}) {
  const id = useId();
  const form = useMemberFields(true);
  const { mutation, pending, retryAt, checking, blocked, verifyAt, verify } =
    useCreateCharacter(account);
  const verifySeconds = useRetrySeconds(verifyAt);
  const online = useOnline();
  const seconds = useRetrySeconds(retryAt);
  const ready =
    online &&
    flow.me.isSuccess &&
    flow.me.fetchStatus === 'idle' &&
    form.valid &&
    !checking &&
    !blocked &&
    !pending &&
    !seconds;
  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const character = form.read();
    if (!character) return;
    const finish = flow.beginCharacter();
    if (!finish) return;
    // 來源卸載後不再接續操作，但建立成功時仍須重讀會員身分。
    void mutation.mutateAsync(character).then(finish, (error: unknown) => {
      finish();
      if (form.report(error)) mutation.reset();
    });
  }
  return (
    <ResponsiveDialog
      open
      mode="identity"
      title={guestCopy.title}
      busy={pending}
      onClose={flow.cancel}
      footer={
        <>
          <Button
            variant="secondary"
            className="enabled:text-action"
            disabled={pending}
            onClick={flow.cancel}
          >
            {copy.cancel}
          </Button>
          <Button type="submit" form={id} disabled={!ready}>
            {pending ? guestCopy.sending : seconds ? guestCopy.retryIn(seconds) : guestCopy.title}
          </Button>
        </>
      }
    >
      <form id={id} noValidate autoComplete="off" onSubmit={submit}>
        <MemberFields id={id} form={form} submitting={pending} />
        {checking && online && <p role="status">{copy.checkingCharacter}</p>}
        {blocked && online && !flow.error && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-sm text-danger">
              {copy.unconfirmedCharacter}
            </p>
            <Button
              type="button"
              variant="secondary"
              disabled={Boolean(verifySeconds) || !flow.canRetry}
              onClick={verify}
            >
              {verifySeconds ? guestCopy.retryIn(verifySeconds) : copy.retry}
            </Button>
          </div>
        )}
        {!checking && !blocked && mutation.error && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(mutation.error)}
          </p>
        )}
        {!online ? <p role="status">{guestCopy.offline}</p> : children}
      </form>
    </ResponsiveDialog>
  );
}

function CharacterRow({
  character,
  current,
  job,
}: {
  character: Character;
  current: boolean;
  job: string;
}) {
  return (
    <li
      className={
        'flex min-h-19 items-center gap-3 rounded-row px-3.5 py-2 ' +
        (current ? 'bg-current-role' : 'bg-nav')
      }
    >
      <Initial name={character.name} size="list" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 leading-6">
          <bdi className="font-bold text-title">{character.name}</bdi>
          {character.player_code && <bdi className="text-xs">#{character.player_code}</bdi>}
        </div>
        <span className="mt-px block text-sm leading-5.5">
          {job} · Lv. {character.level}
        </span>
      </div>
      <div className="grid shrink-0 gap-1.5 text-center text-xs leading-6 font-bold lg:flex lg:leading-6.5">
        {character.is_primary && (
          <span className="w-18 rounded-full bg-badge text-badge-text lg:w-14.5">
            {copy.primary}
          </span>
        )}
        {current && (
          <span className="w-18 rounded-full bg-secondary text-action">
            {copy.currentCharacter}
          </span>
        )}
      </div>
    </li>
  );
}

export function CharactersDialog({
  me,
  flow,
}: {
  me: components['schemas']['IdentityMeResponse'];
  flow: Flow;
}) {
  const list = useCharacters(me.account.id);
  const jobs = useJobClasses();
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(list.error, list.errorUpdatedAt));
  const missing =
    flow.createdCharacter &&
    list.isSuccess &&
    !list.data.some((item) => item.id === me.character?.id);
  const awaitingCharacter =
    flow.createdCharacter &&
    (!online ||
      !list.isSuccess ||
      list.fetchStatus !== 'idle' ||
      missing ||
      flow.me.fetchStatus !== 'idle');
  return (
    <ResponsiveDialog open mode="identity" title={copy.characters} onClose={flow.cancel}>
      <div className="grid gap-4.5 pt-1 pb-1.25">
        {!online ? (
          <p role="status">{guestCopy.offline}</p>
        ) : list.isError || missing ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-danger">
              {missing ? copy.missingCharacter : errorMessage(list.error)}
            </p>
            <Button
              variant="secondary"
              disabled={Boolean(seconds) || list.isFetching}
              onClick={() => {
                void list.refetch();
              }}
            >
              {seconds ? guestCopy.retryIn(seconds) : copy.retry}
            </Button>
          </div>
        ) : list.isPending ? (
          <p role="status">{copy.loadingCharacters}</p>
        ) : list.data.length ? (
          <ul className="grid gap-2">
            {list.data.map((character) => (
              <CharacterRow
                key={character.id}
                character={character}
                current={character.id === me.character?.id}
                job={catalogName(jobs.data, character.job_class_id)}
              />
            ))}
          </ul>
        ) : (
          <p role="status">{copy.noCharacter}</p>
        )}
        <Button
          className="lg:mx-auto lg:w-55"
          disabled={awaitingCharacter}
          onClick={flow.completeCharacters}
        >
          {copy.done}
        </Button>
      </div>
    </ResponsiveDialog>
  );
}
