import { useState } from 'react';
import { errorMessage } from '../../../shared/api';
import { FormDialog } from '../../../shared/ui/form-dialog';
import type { OwnCharacter } from '../../identity';
import { entryCopy, pageCopy as copy } from '../copy';
import { usePartyLimits, usePartyWrites } from '../queries';
import { CharacterInfo, CharacterOptions } from './character-options';

/** 確認要離隊的角色。不知道是哪些角色在隊時 characters 為空，讓所有角色一起離隊。 */
export function LeaveDialog({
  partyId,
  account,
  characters,
  onClose,
}: {
  partyId: string;
  account: string;
  characters: OwnCharacter[];
  onClose: () => void;
}) {
  const { leave } = usePartyWrites();
  const [first, second] = characters;
  const [chosen, choose] = useState(first?.id);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const { seconds } = usePartyLimits();

  async function submit() {
    setPending(true);
    setFailure(undefined);
    try {
      await leave({ partyId, account }, chosen);
      onClose();
    } catch (error) {
      setFailure(errorMessage(error));
      setPending(false);
    }
  }

  return (
    <FormDialog
      title={copy.leave}
      submit={copy.leave}
      sending={entryCopy.sending}
      destructive
      error={failure}
      ready
      pending={pending}
      seconds={seconds}
      onSubmit={() => void submit()}
      onCancel={onClose}
    >
      {second ? (
        <CharacterOptions
          question={copy.leaveWhich}
          characters={characters}
          allowAll
          value={chosen}
          disabled={pending}
          onChange={choose}
        />
      ) : (
        <div className="grid gap-3.5 text-md leading-5.5">
          {first && (
            <div className="flex min-h-16 items-center gap-3 rounded-row bg-current-role p-2.5">
              <CharacterInfo {...first} />
            </div>
          )}
          <p>{first ? copy.leaveOne : copy.leaveEveryone}</p>
        </div>
      )}
    </FormDialog>
  );
}
