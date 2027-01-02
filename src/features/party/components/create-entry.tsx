import { Button } from '../../../shared/ui/button';
import { useOnline } from '../../../shared/ui/connectivity';
import { useMe } from '../../identity';
import { createCopy, entryCopy } from '../copy';
import type { useCreateRoom } from '../hooks/use-create-room';
import type { PartyEntry } from '../hooks/use-party-entry';
import type { GuildTarget } from './create-room';

type Creation = ReturnType<typeof useCreateRoom>;

/** 未登入時先開啟登入。無法開啟的原因由 entry.failure 顯示。 */
export function CreateButton({
  entry,
  creation,
  label = createCopy.create,
  disabled = false,
}: {
  entry: PartyEntry;
  creation: Creation;
  label?: string;
  disabled?: boolean;
}) {
  const online = useOnline();
  return (
    <Button
      className="max-lg:px-3"
      disabled={disabled || !online || entry.active || entry.seconds > 0}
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
          {label}
        </span>
      )}
    </Button>
  );
}

/** 參數見 CreateRoom。 */
export function CreateDialog({
  creation: { creating, Form, close },
  guild,
  hidden = false,
  disabled = false,
  onCreated,
}: {
  creation: Creation;
  guild?: GuildTarget;
  hidden?: boolean;
  disabled?: boolean;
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
        guild={guild}
        open={creating}
        hidden={hidden}
        disabled={disabled}
        onCreated={onCreated}
        onClose={close}
      />
    )
  );
}
