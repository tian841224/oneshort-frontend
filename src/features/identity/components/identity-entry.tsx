import { Button } from '../../../shared/ui/button';
import { ThemeSettings } from '../../../shared/ui/theme-settings';
import { identityCopy as copy } from '../copy';
import { CharacterMenu } from './character-menu';
import { useIdentityPrompt, useRequestIdentity } from './identity-provider';

export function IdentityEntry() {
  const { me, openMembership, openFirstCharacter } = useIdentityPrompt();
  const request = useRequestIdentity();
  if (me.isSuccess && me.data) {
    return (
      <CharacterMenu
        key={[me.data.account.id, me.data.account.kind, me.data.character?.id].join(':')}
        me={me.data}
        onMembership={openMembership}
        onFirstCharacter={openFirstCharacter}
      />
    );
  }
  return (
    <>
      <ThemeSettings />
      {me.isPending && me.fetchStatus === 'fetching' ? (
        <span aria-busy="true" className="block h-11 w-16 rounded-lg bg-surface">
          <span className="sr-only">{copy.reading}</span>
        </span>
      ) : (
        <Button
          aria-haspopup="dialog"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            request();
          }}
        >
          {me.isSuccess ? copy.login : copy.checking}
        </Button>
      )}
    </>
  );
}
