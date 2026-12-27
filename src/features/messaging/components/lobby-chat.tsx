import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import {
  type OwnCharacter,
  useIsSwitchingCharacter,
  type useMe,
  useRequestIdentity,
} from '../../identity';
import { chatCopy as copy } from '../copy';
import { useLobbyEvents } from '../events';
import { useOutbox } from '../hooks/use-outbox';
import { useLobbyMessages } from '../queries';
import { isBlank, isTooLong } from '../rules';
import { Composer } from './composer';
import { MessageList } from './message-list';
import { MessagesSkeleton } from './messages-skeleton';

const tooLong = new ApiError({ status: 0, code: 'MESSAGING_CHAT_MESSAGE_TOO_LONG' });
const noCharacter = new ApiError({ status: 0, code: 'IDENTITY_CURRENT_CHARACTER_REQUIRED' });

/** 大廳聊天，填滿外層剩下的高度。 */
export function LobbyChat({
  me,
  own,
}: {
  me: ReturnType<typeof useMe>['data'];
  own: OwnCharacter[] | undefined;
}) {
  useLobbyEvents();
  const history = useLobbyMessages();
  const requestIdentity = useRequestIdentity();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  // 後端以收到當下的目前角色發言。切換有結果前不知道會是哪一個，不能送出或重送。
  const switching = useIsSwitchingCharacter();
  const outbox = useOutbox(switching ? null : me?.character, (body, reason) => {
    setDraft((current) => (current ? body + ' ' + current : body));
    setError(reason);
  });
  const seconds = useRetrySeconds(outbox.lockedUntil);

  function send() {
    if (isBlank(draft)) return;
    if (!me) {
      requestIdentity();
      return;
    }
    if (!me.character || isTooLong(draft)) {
      setError(errorMessage(me.character ? tooLong : noCharacter));
      return;
    }
    outbox.send(draft, me.character);
    setDraft('');
    setError(undefined);
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <h2 className="text-xl font-bold text-title">{copy.title}</h2>
      {history.isError && <HistoryError history={history} />}
      {history.isPending ? (
        <MessagesSkeleton />
      ) : (
        <MessageList
          messages={history.data}
          own={own}
          pending={outbox.pending}
          limited={seconds > 0}
        />
      )}
      <Composer
        draft={draft}
        error={error}
        seconds={seconds}
        // 還不知道是誰時無法判斷要送出或先登入。
        ready={me !== undefined && !switching}
        onChange={(text) => {
          setDraft(text);
          setError(undefined);
        }}
        onSend={send}
      />
    </section>
  );
}

function HistoryError({ history }: { history: UseQueryResult }) {
  const seconds = useRetrySeconds(retryDeadline(history.error, history.errorUpdatedAt));
  return (
    <div className="mt-3.5 grid justify-items-start gap-3">
      <p role="alert" className="text-md text-danger">
        {errorMessage(history.error)}
      </p>
      <Button
        variant="secondary"
        disabled={history.isFetching || seconds > 0}
        onClick={() => void history.refetch()}
      >
        {seconds ? commonCopy.retryIn(seconds) : copy.reload}
      </Button>
    </div>
  );
}
