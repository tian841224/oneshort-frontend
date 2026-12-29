import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { discordCopy, identityCopy as copy } from '../copy';
import type { useIdentityFlow } from '../hooks/use-identity-flow';
import { CharactersDialog, CreateCharacterDialog } from './character-dialog';
import { QuickDialog } from './quick-dialog';

type Flow = ReturnType<typeof useIdentityFlow>;

function IdentityStatus({ flow }: { flow: Flow }) {
  const online = useOnline();
  const error =
    flow.error ??
    (flow.step === 'unconfirmed'
      ? flow.confirmingMember
        ? copy.unconfirmedMember
        : copy.unconfirmed
      : undefined);
  if (!online) return <p role="status">{commonCopy.offline}</p>;
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-danger">
          {error}
        </p>
        <Button variant="secondary" disabled={!flow.canRetry} onClick={flow.retry}>
          {flow.retrySeconds ? commonCopy.retryIn(flow.retrySeconds) : copy.retry}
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
  if (flow.step === 'quick' || flow.step === 'guest') {
    return <QuickDialog flow={flow}>{flow.error && <IdentityStatus flow={flow} />}</QuickDialog>;
  }
  if (flow.step === 'create' && flow.creationAccount) {
    return (
      <CreateCharacterDialog flow={flow} account={flow.creationAccount}>
        {flow.error && <IdentityStatus flow={flow} />}
      </CreateCharacterDialog>
    );
  }
  if (flow.characterListMember) {
    return <CharactersDialog me={flow.characterListMember} flow={flow} />;
  }
  if (flow.step === 'rejected') {
    return (
      <ResponsiveDialog
        open
        mode="compact"
        title={flow.title ?? discordCopy.failedTitle}
        onClose={flow.cancel}
        footer={
          <Button variant="secondary" className="enabled:text-action" onClick={flow.cancel}>
            {copy.back}
          </Button>
        }
      >
        <p role="alert" className="py-1 text-lg leading-6.5">
          {flow.notice ?? flow.hint}
        </p>
      </ResponsiveDialog>
    );
  }
  const changed = flow.step === 'changed';
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={changed ? copy.changed : flow.checkingTitle}
      onClose={flow.cancel}
      footer={
        <Button variant="secondary" onClick={flow.cancel}>
          {changed ? copy.back : copy.cancel}
        </Button>
      }
    >
      {changed && <p role="status">{copy.changedHint}</p>}
      {(!changed || flow.error) && <IdentityStatus flow={flow} />}
    </ResponsiveDialog>
  );
}
