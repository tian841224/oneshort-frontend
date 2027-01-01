import { useState } from 'react';
import { ApiError, errorMessage, NetworkError, useRetrySeconds } from '../../../shared/api';
import { formatCountdown } from '../../../shared/time/schedule';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { confirmedMe, useMe } from '../../identity';
import { entryCopy, idleCopy as copy } from '../copy';
import { PartySubscription, useIdleEvents, usePartyChanges } from '../events';
import { FINAL_WARNING_SECONDS } from '../idle';
import { useIdleWarnings, usePartyLimits, usePartyWrites } from '../queries';

type Warning = ReturnType<typeof useIdleWarnings>[number];

/** 本人的房間因閒置而隱藏時，不論在哪個頁面都詢問是否還在，一次一間。 */
export function IdlePrompt() {
  const me = confirmedMe(useMe());
  const account = me?.account.id;
  const warnings = useIdleWarnings(account);
  /** 這個分頁已經處理過的提醒。 */
  const [handled, setHandled] = useState<string[]>([]);
  useIdleEvents(me === null ? null : account);
  const warning = warnings.find(({ id }) => !handled.includes(id));
  return (
    account &&
    warning && (
      <IdleDialog
        key={warning.id}
        account={account}
        warning={warning}
        onClose={() => {
          setHandled((ids) => [...ids, warning.id]);
        }}
      />
    )
  );
}

function IdleDialog({
  account,
  warning: { party, final, at },
  onClose,
}: {
  account: string;
  warning: Warning;
  onClose: () => void;
}) {
  const { confirm } = usePartyWrites();
  const { seconds } = usePartyLimits();
  // 裝置的時間可能比後端慢，剩餘時間不會超過期限。
  const left = Math.min(
    useRetrySeconds(final ? at + FINAL_WARNING_SECONDS * 1000 : 0),
    FINAL_WARNING_SECONDS,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  // 其他人先確認、有人操作房間或房間關閉後，重讀的房間就不再需要確認。
  const reread = usePartyChanges(party);

  async function send() {
    setPending(true);
    setError(undefined);
    try {
      await confirm({ partyId: party.id, account });
      onClose();
    } catch (failure) {
      // 房間已經恢復或關閉，或已經不是能確認的人，不必再確認。
      if (
        failure instanceof ApiError &&
        (failure.code === 'PARTY_IDLE_ACTION_EXPIRED' || failure.code === 'ACCESS_FORBIDDEN')
      )
        onClose();
      else setError(failure);
    }
    setPending(false);
  }

  function reason() {
    if (!error) return undefined;
    if (error instanceof NetworkError) return left ? copy.offlineInTime : copy.offline;
    return errorMessage(error);
  }

  return (
    <>
      <PartySubscription account={account} partyId={party.id} onJoined={() => void reread()} />
      <FormDialog
        title={copy.title}
        submit={error ? copy.retry : copy.confirm}
        sending={entryCopy.sending}
        cancel={copy.later}
        error={reason()}
        ready
        pending={pending}
        seconds={seconds}
        onSubmit={() => void send()}
        onCancel={onClose}
      >
        {final ? (
          <p role="timer" className="text-md leading-5.5 text-danger">
            {left ? copy.closingIn(formatCountdown(left)) : copy.closing}
          </p>
        ) : (
          <p className="text-md leading-5.5 text-danger">{copy.hidden}</p>
        )}
        <p className="font-bold text-title [overflow-wrap:anywhere]">{party.title}</p>
      </FormDialog>
    </>
  );
}
