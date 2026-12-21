import { useCallback, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { errorMessage, notifySessionChanged } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { retryDeadline, useMe, useReadMeState, useSessionSync } from '../queries';
import { useRetrySeconds } from './use-retry-seconds';

type Me = components['schemas']['IdentityMeResponse'];
type Created = components['schemas']['IdentityGuestSessionResponse'];
interface Actor {
  account: Pick<Me['account'], 'id' | 'kind'>;
  character: Pick<NonNullable<Me['character']>, 'id'> | null;
}
export type Resume = (me: Me) => void;
export type Entry = 'choice' | 'guest';
interface Prompt {
  step: Entry | 'checking' | 'confirming' | 'unconfirmed' | 'changed';
  entry: Entry;
  source: string | null;
  resume?: Resume | undefined;
  expected?: Actor | null | undefined;
}

function identify(me: Actor): Actor {
  return {
    account: { id: me.account.id, kind: me.account.kind },
    character: me.character && { id: me.character.id },
  };
}

function sameActor(before: Actor | null, current: Actor | null) {
  return (
    before?.account.id === current?.account.id &&
    before?.account.kind === current?.account.kind &&
    before?.character?.id === current?.character?.id
  );
}

export function useIdentityFlow() {
  const me = useMe();
  const readMeState = useReadMeState();
  const online = useOnline();
  const retrySeconds = useRetrySeconds(retryDeadline(me.error, me.errorUpdatedAt));
  // 查詢通知可能先於下一次渲染抵達，必須立即記下待接續的操作或取消結果。
  const active = useRef<Prompt | null>(null);
  const writing = useRef<{ observed?: Actor } | null>(null);
  const [prompt, renderPrompt] = useState<Prompt | null>(null);
  // 初次查詢期間取得的入口可能很晚才呼叫。遇到身分通知或實際換人時，這批入口就失效。
  const firstActor = useRef<Actor | null | 'changed' | undefined>(me.data && identify(me.data));
  const [beforeReset, remember] = useState<Actor | null>();
  const setPrompt = useCallback((next: Prompt | null) => {
    active.current = next;
    writing.current = null;
    renderPrompt(next);
  }, []);
  useSessionSync(
    (reason) => {
      firstActor.current = 'changed';
      // null 是確認未登入。連續重讀尚無結果時沿用第一筆識別值。
      if (me.data !== undefined) remember(me.data && identify(me.data));
      const pending = active.current;
      if (!pending && reason === 'expired') {
        setPrompt({ step: 'checking', entry: 'choice', source: null });
      } else if (pending?.step === 'checking' && pending.resume && pending.expected === undefined) {
        // 第一次查詢完成前已收到身分變更，沒有原身分可供核對。
        setPrompt({ step: 'changed', entry: pending.entry, source: pending.source });
      }
    },
    (current) => {
      const first = firstActor.current;
      if (first === undefined) firstActor.current = current && identify(current);
      else if (first !== 'changed' && !sameActor(first, current)) firstActor.current = 'changed';
      remember(undefined);
      const pending = active.current;
      if (!pending) return;
      const { step, expected, resume, entry, source } = pending;
      if (step === 'checking' && expected !== undefined && !sameActor(expected, current)) {
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      if (step === 'checking' && !current) {
        setPrompt({ ...pending, step: entry });
        return;
      }
      if (step === 'changed') return;
      if (step !== 'checking' && !expected) {
        const attempt = writing.current;
        if (!current && !attempt?.observed) return;
        // 建角回應的標頭可能先於本文觸發重讀。只暫存這次寫入可能建立的同一名訪客。
        if (
          attempt &&
          current?.account.kind === 'GUEST' &&
          (!attempt.observed || sameActor(attempt.observed, current))
        ) {
          attempt.observed = identify(current);
          return;
        }
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      if (!current) {
        setPrompt({ ...pending, step: 'unconfirmed' });
        return;
      }
      if (
        step !== 'checking' &&
        expected &&
        (current.account.kind !== 'GUEST' || !sameActor(expected, current))
      ) {
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      setPrompt(null);
      resume?.(current);
    },
  );

  const canRetry = online && me.fetchStatus === 'idle' && !retrySeconds;
  const cancelSource = useCallback(
    (source: string) => {
      if (active.current?.source === source) setPrompt(null);
    },
    [setPrompt],
  );
  return {
    me,
    cancelSource,
    step: prompt?.step ?? 'closed',
    request: (resume?: Resume, entry: Entry = 'choice', source: string | null = null) => {
      if (active.current) return;
      // 重讀可能早於畫面更新開始或結束。操作當下核對查詢狀態，避免把操作交給另一個身分。
      const { data: latest, ready } = readMeState();
      const shown = me.data === undefined ? beforeReset : me.data;
      const original = shown === undefined ? firstActor.current : shown;
      if (resume && original === 'changed') {
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      const actor = original === 'changed' ? undefined : original;
      if (ready && actor !== undefined && latest !== undefined && !sameActor(actor, latest)) {
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      if (ready && latest) {
        resume?.(latest);
        return;
      }
      const step = ready ? entry : 'checking';
      const expected = actor && identify(actor);
      setPrompt({ step, entry, resume, source, expected });
    },
    chooseGuest: () => {
      if (prompt?.step === 'choice' && active.current === prompt) {
        setPrompt({ ...prompt, step: 'guest' });
      }
    },
    cancel: () => {
      setPrompt(null);
    },
    beginGuest: () => {
      if (prompt?.step !== 'guest' || active.current !== prompt || writing.current) return;
      const attempt: { observed?: Actor } = {};
      writing.current = attempt;
      return (created?: Created) => {
        // 同一張表單可能已取消、重新開啟或轉為其他身分，舊請求只負責通知重讀。
        if (writing.current === attempt) {
          writing.current = null;
          if (attempt.observed && (!created || !sameActor(attempt.observed, created))) {
            setPrompt({ step: 'changed', entry: prompt.entry, source: prompt.source });
          } else if (created) {
            setPrompt({ ...prompt, expected: identify(created), step: 'confirming' });
          }
        }
        if (created) notifySessionChanged();
      };
    },
    error: me.error ? errorMessage(me.error) : undefined,
    canRetry,
    retrySeconds,
    retry: () => {
      if (canRetry) void me.refetch();
    },
  };
}
