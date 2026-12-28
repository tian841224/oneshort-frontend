import { useState } from 'react';
import { ApiError, errorMessage } from '../../../shared/api';
import { FormDialog } from '../../../shared/ui/form-dialog';
import type { OwnCharacter } from '../../identity';
import { entryCopy } from '../copy';
import { memberCopy as copy, pageCopy, seatCopy } from '../page-copy';
import { usePartyLimits, usePartyWrites } from '../queries';
import type { OwnApplication } from '../room';
import { CharacterInfo, CharacterOptions, type Choice } from './character-options';

/** 對席位上的角色要做的操作。seat 是席位的順序。 */
export type MemberAction =
  /**
   * 不知道是哪些角色在隊時 characters 為空，讓所有角色一起離隊。
   * 讀不到角色清單時 complete 為 false，可能還有其他角色在隊。
   */
  | { kind: 'leave'; characters: OwnCharacter[]; complete: boolean }
  /** characters 是申請的角色中已知的部分。不在房間頁操作時沒有 seat，改以 room 說明是哪一間房。 */
  | {
      kind: 'withdraw';
      seat?: number;
      room?: string;
      characters: OwnCharacter[];
      applications: [OwnApplication, ...OwnApplication[]];
    }
  | { kind: 'remove'; seat: number; character: Choice }
  | { kind: 'kick'; seat: number; character: Choice; memberId: string };

/** 視窗的文字與角色。有多個角色時改問 which。 */
function describe(action: MemberAction) {
  switch (action.kind) {
    case 'leave':
      return {
        title: pageCopy.leave,
        submit: pageCopy.leave,
        characters: action.characters,
        question: action.characters.length ? pageCopy.leaveOne : pageCopy.leaveEveryone,
        which: pageCopy.leaveWhich,
      };
    case 'withdraw':
      return {
        title: copy.withdrawTitle,
        submit: copy.withdraw,
        cancel: copy.back,
        characters: action.characters,
        question: copy.withdrawQuestion,
        which: copy.withdrawWhich,
      };
    case 'remove':
      return {
        title: seatCopy.removeTitle,
        submit: seatCopy.remove,
        characters: [action.character],
        question: seatCopy.removeQuestion,
      };
    case 'kick':
      return {
        title: copy.kickTitle,
        submit: copy.kick,
        characters: [action.character],
        question: copy.kickQuestion(action.character.name),
      };
  }
}

/** 對象在確認前就已離隊，或申請已經處理過，再送出也不會成功。回傳要在房間頁說明的原因。 */
function settled(action: MemberAction, error: unknown) {
  if (!(error instanceof ApiError)) return undefined;
  switch (action.kind) {
    case 'leave':
      return undefined;
    case 'withdraw':
      return error.code === 'PARTY_APPLICATION_NOT_PENDING' ||
        error.code === 'PARTY_APPLICATION_NOT_FOUND'
        ? errorMessage(error)
        : undefined;
    case 'remove':
    case 'kick':
      return error.code === 'PARTY_MEMBER_NOT_FOUND'
        ? copy.alreadyGone(action.character.name)
        : undefined;
  }
}

/** 離隊、取消申請、移除分身與踢出隊員前的確認。 */
export function MemberDialog({
  action,
  partyId,
  account,
  onLeaving,
  onClose,
}: {
  action: MemberAction;
  partyId: string;
  account: string;
  /** 本人離隊，送出前呼叫。 */
  onLeaving?: () => void;
  /** reason 是不必再送出的原因，成功或取消時沒有。 */
  onClose: (reason?: string) => void;
}) {
  const write = usePartyWrites();
  const { title, submit, cancel, characters, question, which } = describe(action);
  const [first, second] = characters;
  const room = action.kind === 'withdraw' ? action.room : undefined;
  const [chosen, choose] = useState(first?.id);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const { seconds } = usePartyLimits();

  function send() {
    const target = { partyId, account };
    switch (action.kind) {
      case 'leave':
        onLeaving?.();
        return write.leave(target, chosen, !chosen || (action.complete && !second));
      case 'withdraw': {
        const { applications } = action;
        const { id } =
          applications.find(({ character_id }) => character_id === chosen) ?? applications[0];
        return write.withdraw(target, id);
      }
      case 'remove':
        return write.leave(target, action.character.id, false);
      case 'kick':
        return write.kick(target, action.memberId);
    }
  }

  async function confirm() {
    setPending(true);
    setFailure(undefined);
    try {
      await send();
      onClose();
    } catch (error) {
      const reason = settled(action, error);
      if (reason) {
        onClose(reason);
        return;
      }
      setFailure(errorMessage(error));
      setPending(false);
    }
  }

  return (
    <FormDialog
      title={title}
      submit={submit}
      sending={entryCopy.sending}
      {...(cancel && { cancel })}
      destructive
      error={failure}
      ready
      pending={pending}
      seconds={seconds}
      onSubmit={() => void confirm()}
      onCancel={() => {
        onClose();
      }}
    >
      {second && which ? (
        <CharacterOptions
          question={which}
          characters={characters}
          allowAll={action.kind === 'leave'}
          value={chosen}
          disabled={pending}
          onChange={choose}
        />
      ) : (
        <div className="grid gap-3 text-md leading-5.5">
          <p className="text-danger">{question}</p>
          {(first ?? room) && (
            <div
              className={
                'flex min-h-16 items-center gap-3 rounded-row p-2.5 ' +
                (action.kind === 'kick' ? 'bg-nav' : 'bg-current-role')
              }
            >
              {first ? (
                <CharacterInfo
                  {...first}
                  seat={'seat' in action && action.seat ? seatCopy.order(action.seat) : undefined}
                  detail={room}
                  other={action.kind === 'kick'}
                />
              ) : (
                <span className="truncate text-lg font-bold text-title">{room}</span>
              )}
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}
