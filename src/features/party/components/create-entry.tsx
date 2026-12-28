import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { useMe } from '../../identity';
import { createCopy, entryCopy } from '../copy';
import type { useCreateRoom } from '../hooks/use-create-room';
import type { PartyEntry } from '../hooks/use-party-entry';

type Creation = ReturnType<typeof useCreateRoom>;

/** 未登入時先開啟登入。無法開啟的原因由 entry.failure 顯示。 */
export function CreateButton({ entry, creation }: { entry: PartyEntry; creation: Creation }) {
  const online = useOnline();
  return (
    <Button
      className="max-lg:px-3"
      disabled={!online || entry.active || entry.seconds > 0}
      onClick={() => {
        entry.create(creation.open);
      }}
    >
      {/* 下載期間不停用，視窗關閉後焦點才能回到按鈕。重複按不會重複下載。 */}
      {creation.creating && !creation.Form ? (
        entryCopy.sending
      ) : (
        <span>
          <span aria-hidden="true">＋ </span>
          {createCopy.create}
        </span>
      )}
    </Button>
  );
}

export function CreateDialog({
  creation: { creating, Form, close },
  onCreated,
}: {
  creation: Creation;
  onCreated: (partyId: string) => void;
}) {
  const { data: me } = useMe();
  return (
    Form &&
    creating !== undefined &&
    me?.character && (
      <Form
        key={me.account.id}
        leader={me.character}
        guest={me.account.kind === 'GUEST'}
        open={creating}
        onCreated={onCreated}
        onClose={close}
      />
    )
  );
}
