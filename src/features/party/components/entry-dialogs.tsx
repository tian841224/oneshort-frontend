import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, errorMessage } from '../../../shared/api';
import { control, hint } from '../../../shared/ui/field';
import { FormDialog } from '../../../shared/ui/form-dialog';
import type { OwnCharacter } from '../../identity';
import { entryCopy as copy, roomCopy } from '../copy';
import type { PartyEntry } from '../hooks/use-party-entry';
import { type Password, usePartyLimits } from '../queries';
import { isPassword, isPasswordTooLong } from '../rules';
import { CharacterOptions } from './character-options';

/** 進房流程中需要使用者補充的內容：房間密碼，或要加入的角色。 */
export function EntryDialogs({ entry: { step, cancel, seconds } }: { entry: PartyEntry }) {
  if (!step) return null;
  // 手機的預覽會讓主畫面失效，視窗要放在主畫面之外才能操作。
  return createPortal(
    step.kind === 'password' ? (
      <PasswordDialog expired={step.expired} onSubmit={step.submit} onCancel={cancel} />
    ) : (
      <CharacterDialog {...step} seconds={seconds} onCancel={cancel} />
    ),
    document.body,
  );
}

function PasswordDialog({
  expired,
  onSubmit,
  onCancel,
}: {
  expired: boolean;
  onSubmit: (password: Password) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [password, setPassword] = useState<Password>({ value: '', id: '' });
  const [failure, setFailure] = useState<{ text: string; incorrect: boolean } | undefined>(
    expired ? { text: copy.passwordExpired, incorrect: false } : undefined,
  );
  const [pending, setPending] = useState(false);
  const { passwordSeconds } = usePartyLimits();
  const error = isPasswordTooLong(password.value) ? copy.passwordTooLong : failure?.text;

  async function submit() {
    setPending(true);
    setFailure(undefined);
    try {
      await onSubmit(password);
    } catch (reason) {
      setFailure({
        text: errorMessage(reason),
        incorrect: reason instanceof ApiError && reason.code === 'PARTY_PASSWORD_INCORRECT',
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <FormDialog
      title={copy.passwordTitle}
      submit={copy.confirm}
      sending={copy.sending}
      // 猜錯的次數有上限，同一組錯誤的密碼不重送。
      ready={isPassword(password.value) && !failure?.incorrect}
      pending={pending}
      seconds={passwordSeconds}
      onSubmit={() => void submit()}
      onCancel={onCancel}
    >
      <div>
        {/* 沒有錯誤時也保留一行，出現訊息時欄位不會移動。 */}
        <div className="min-h-5.5 text-md leading-5.5 text-danger">
          {error && (
            <p id={id + '-error'} role="alert">
              {error}
            </p>
          )}
        </div>
        <label htmlFor={id} className="mt-3 mb-1.5 block text-sm leading-5 font-bold">
          {copy.password}
        </label>
        <input
          {...hint(id, error)}
          type="password"
          autoComplete="off"
          className={control}
          value={password.value}
          readOnly={pending}
          onChange={({ target }) => {
            setPassword({ value: target.value, id: crypto.randomUUID() });
            setFailure(undefined);
          }}
        />
      </div>
    </FormDialog>
  );
}

function CharacterDialog({
  applying,
  characters,
  confirm,
  seconds,
  onCancel,
}: {
  applying: boolean;
  characters: OwnCharacter[];
  confirm: (character: OwnCharacter) => void;
  seconds: number;
  onCancel: () => void;
}) {
  const [chosen, choose] = useState(characters[0]?.id);
  const character = characters.find(({ id }) => id === chosen);
  return (
    <FormDialog
      title={copy.chooseTitle}
      submit={applying ? roomCopy.apply : roomCopy.join}
      sending={copy.sending}
      ready={character !== undefined}
      pending={false}
      seconds={seconds}
      onSubmit={() => {
        if (character) confirm(character);
      }}
      onCancel={onCancel}
    >
      <CharacterOptions
        question={applying ? copy.chooseApply : copy.chooseJoin}
        characters={characters}
        value={chosen}
        onChange={choose}
      />
    </FormDialog>
  );
}
