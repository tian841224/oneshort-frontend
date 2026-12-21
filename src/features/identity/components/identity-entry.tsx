import { UserRound } from 'lucide-react';
import { Button } from '../../../shared/ui/button';
import { identityCopy as copy } from '../copy';
import { useIdentityPrompt, useRequestIdentity } from './identity-provider';

export function IdentityEntry() {
  const { me } = useIdentityPrompt();
  const request = useRequestIdentity();
  if (me.isPending && me.fetchStatus === 'fetching') {
    return (
      <span aria-busy="true" className="block h-11 w-16 rounded-lg bg-surface">
        <span className="sr-only">{copy.reading}</span>
      </span>
    );
  }
  if (!me.isSuccess || !me.data) {
    return (
      <Button
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          request();
        }}
      >
        {me.isSuccess ? copy.login : copy.checking}
      </Button>
    );
  }
  const kind = me.data.account.kind === 'GUEST' ? copy.guestLabel : copy.member;
  return (
    <span
      aria-live="polite"
      className="flex min-w-0 items-center gap-2 text-md font-bold text-title"
    >
      <UserRound aria-hidden="true" size={20} className="hidden shrink-0 text-accent lg:block" />
      {me.data.character && <span className="sr-only">{kind}</span>}
      <bdi className="max-w-44 truncate">{me.data.character?.name ?? kind}</bdi>
    </span>
  );
}
