import { ChevronRight, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { guestCopy, identityCopy as copy } from '../copy';
import type { useIdentityFlow } from '../hooks/use-identity-flow';
import { GuestDialog } from './guest-dialog';

type Flow = ReturnType<typeof useIdentityFlow>;

function JoinOptions({ chooseGuest }: Pick<Flow, 'chooseGuest'>) {
  const options = [
    { icon: ShieldCheck, label: copy.discord, hint: copy.discordHint },
    { icon: LockKeyhole, label: copy.quick, hint: copy.quickHint },
    { icon: UserRound, label: copy.guest, hint: copy.guestHint, action: chooseGuest },
  ];
  return (
    <div className="grid gap-4">
      {options.map(({ icon: Icon, label, hint, action }) => (
        <button
          key={label}
          type="button"
          disabled={!action}
          className="flex min-h-20 items-center gap-3 rounded-lg bg-canvas px-3 py-3 text-left enabled:hover:bg-secondary lg:gap-4 lg:px-4"
          onClick={action}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-selected text-accent">
            <Icon aria-hidden="true" size={20} />
          </span>
          <span className="flex-1">
            <span className="block text-md font-bold text-title">{label}</span>
            <span className="mt-1 block text-xs text-muted">{hint}</span>
          </span>
          {action ? (
            <span className="flex items-center gap-1 text-xs font-bold text-accent">
              {copy.next} <ChevronRight size={14} aria-hidden="true" />
            </span>
          ) : (
            <span className="text-xs text-muted">{copy.unavailable}</span>
          )}
        </button>
      ))}
    </div>
  );
}

function IdentityStatus({ flow }: { flow: Flow }) {
  const online = useOnline();
  const error = flow.error ?? (flow.step === 'unconfirmed' ? copy.unconfirmed : undefined);
  if (!online) return <p role="status">{guestCopy.offline}</p>;
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-danger">
          {error}
        </p>
        <Button variant="secondary" disabled={!flow.canRetry} onClick={flow.retry}>
          {flow.retrySeconds ? guestCopy.retryIn(flow.retrySeconds) : copy.retry}
        </Button>
      </div>
    );
  }
  return (
    <p role="status" className="rounded-md bg-canvas p-4 text-muted">
      {copy.reading}
    </p>
  );
}

export function IdentityDialog({ flow }: { flow: Flow }) {
  if (flow.step === 'closed') return null;
  if (flow.step === 'guest') {
    return <GuestDialog flow={flow}>{flow.error && <IdentityStatus flow={flow} />}</GuestDialog>;
  }
  const changed = flow.step === 'changed';
  const choice = flow.step === 'choice';
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={choice ? copy.choice : changed ? copy.changed : copy.checking}
      onClose={flow.cancel}
      footer={
        <Button variant="secondary" onClick={flow.cancel}>
          {changed ? copy.back : copy.cancel}
        </Button>
      }
    >
      {choice && <JoinOptions chooseGuest={flow.chooseGuest} />}
      {changed && <p role="status">{copy.changedHint}</p>}
      {((!choice && !changed) || flow.error) && <IdentityStatus flow={flow} />}
    </ResponsiveDialog>
  );
}
