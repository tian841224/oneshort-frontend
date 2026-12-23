import { ChevronRight } from 'lucide-react';
import { type SyntheticEvent, useId, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { errorMessage } from '../../../shared/api';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { catalogName, useJobClasses } from '../../catalog';
import { guestCopy, identityCopy as copy } from '../copy';
import { useProfileFields } from '../hooks/use-profile-fields';
import { useRetrySeconds } from '../hooks/use-retry-seconds';
import { useUpdateCharacter } from '../queries';
import { Initial } from './initial';
import { ProfileFields } from './profile-fields';

type Character = NonNullable<components['schemas']['IdentityMeResponse']['character']>;

function EditRole({
  character,
  onBack,
  onClose,
}: {
  character: Character;
  onBack: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const form = useProfileFields(true, character);
  const { mutation, retryAt } = useUpdateCharacter(character.id);
  const online = useOnline();
  const seconds = Math.max(useRetrySeconds(retryAt), form.jobSeconds);
  const pending = mutation.isPending;
  const ready = online && form.valid && !pending && !seconds;
  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const { name, job_class_id, level } = form.getValues();
    mutation.mutate(
      { name, job_class_id, level },
      {
        onSuccess: onBack,
        onError: (error) => {
          if (form.report(error)) mutation.reset();
        },
      },
    );
  }
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={copy.editRole}
      busy={pending}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="secondary"
            className="enabled:text-action"
            disabled={pending}
            onClick={onBack}
          >
            {copy.back}
          </Button>
          <Button type="submit" form={id} disabled={!ready}>
            {seconds ? guestCopy.retryIn(seconds) : pending ? copy.saving : copy.save}
          </Button>
        </>
      }
    >
      <form id={id} className="grid gap-4.5 pb-1" noValidate autoComplete="off" onSubmit={submit}>
        <ProfileFields id={id} form={form} submitting={pending} />
        {mutation.error && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(mutation.error)}
          </p>
        )}
        {!online && <p role="status">{guestCopy.offline}</p>}
      </form>
    </ResponsiveDialog>
  );
}

export function RoleDialog({
  character,
  onRegister,
  onClose,
}: {
  character: Character;
  onRegister: () => void;
  onClose: () => void;
}) {
  const jobs = useJobClasses();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <EditRole
        character={character}
        onBack={() => {
          setEditing(false);
        }}
        onClose={onClose}
      />
    );
  }
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={copy.myRole}
      onClose={onClose}
      footer={<Button onClick={onRegister}>{copy.joinMember}</Button>}
    >
      <button
        type="button"
        className="-mb-1 flex min-h-19 w-full items-center gap-3.5 rounded-lg border border-divider bg-nav px-3 py-2.75 text-left text-muted hover:border-primary"
        onClick={() => {
          setEditing(true);
        }}
      >
        <Initial name={character.name} size="card" />
        <span className="min-w-0 flex-1">
          <bdi className="block text-prominent leading-6 font-bold wrap-anywhere text-title">
            {character.name}
          </bdi>
          <span className="mt-0.5 block text-sm leading-5">
            {catalogName(jobs.data, character.job_class_id)} · Lv. {character.level}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-badge px-3 text-xs leading-6.75 font-bold text-badge-text">
          {copy.guestLabel}
        </span>
        <ChevronRight aria-hidden="true" size={18} className="shrink-0" />
      </button>
    </ResponsiveDialog>
  );
}
