import { useCallback, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import {
  errorMessage,
  notifySessionChanged,
  retryDeadline,
  useRetrySeconds,
} from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import { identityCopy, linkCopy, pinCopy } from '../copy';
import { useMe, useReadMeState, useRefreshCharacters, useSessionSync } from '../queries';

type Me = components['schemas']['IdentityMeResponse'];
interface Actor {
  account: Pick<Me['account'], 'id' | 'kind'>;
  character: Pick<NonNullable<Me['character']>, 'id'> | null;
}
type QuickIntent = components['schemas']['IdentityQuickLoginIntent'];
interface WriteAttempt {
  kind: Actor['account']['kind'];
  observed?: Actor;
}
export type Resume = (me: Me) => void;
export type Entry = 'quick' | 'guest';
interface Prompt {
  step:
    | Entry
    | 'create'
    | 'characters'
    | 'checking'
    | 'awaiting'
    | 'confirming'
    | 'unconfirmed'
    | 'changed'
    | 'rejected';
  entry: Entry;
  source: string | null;
  resume?: Resume | undefined;
  intent?: QuickIntent;
  returnTo?: string | undefined;
  /** 失敗原因。 */
  notice?: string | undefined;
  /** 開啟登入的原因，不是錯誤。 */
  hint?: string | undefined;
  /** 重新登入時帶入的登入帳號。 */
  accountName?: string | undefined;
  /** 不開登入表單、只顯示說明時的標題。 */
  title?: string | undefined;
  checkingTitle?: string;
  /** 核對後確認是訪客時仍開啟登入，不當成已有可用的身分。 */
  allowGuest?: boolean;
  /** 已是會員時不開登入表單，只顯示 notice 或 hint。 */
  notifyMember?: boolean;
  createdCharacter?: boolean;
  guest?: ReturnType<typeof guestProfile>;
  expected?: Actor | null | undefined;
}

function identify(me: Actor): Actor {
  return {
    account: { id: me.account.id, kind: me.account.kind },
    character: me.character && { id: me.character.id },
  };
}

function guestProfile({ account, character }: Me) {
  return {
    account: { id: account.id, kind: account.kind },
    character: character && {
      id: character.id,
      name: character.name,
      job_class_id: character.job_class_id,
      level: character.level,
      player_code: character.player_code,
    },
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
  const refreshCharacters = useRefreshCharacters();
  const retrySeconds = useRetrySeconds(retryDeadline(me.error, me.errorUpdatedAt));
  // 查詢通知可能先於下一次渲染抵達，必須立即記下待接續的操作或取消結果。
  const active = useRef<Prompt | null>(null);
  const writing = useRef<WriteAttempt | null>(null);
  const [prompt, renderPrompt] = useState<Prompt | null>(null);
  // 初次查詢期間取得的入口可能很晚才呼叫。遇到身分通知或實際換人時，這批入口就失效。
  const firstActor = useRef<Actor | null | 'changed' | undefined>(me.data && identify(me.data));
  const [beforeReset, remember] = useState<Actor | null>();
  const [menuRequested, requestMenu] = useState(false);
  const setPrompt = useCallback((next: Prompt | null) => {
    active.current = next;
    writing.current = null;
    renderPrompt(next);
  }, []);
  /** 身分尚未確認時先核對，確認不是會員後才開啟登入。 */
  function openLogin(
    options: Pick<
      Prompt,
      | 'source'
      | 'returnTo'
      | 'notice'
      | 'hint'
      | 'accountName'
      | 'title'
      | 'notifyMember'
      | 'intent'
    >,
  ) {
    if (active.current) return;
    const { data, ready } = readMeState();
    const next: Prompt = { ...options, entry: 'quick', allowGuest: true, step: 'checking' };
    if (!ready || data === undefined) setPrompt(next);
    else if (data?.account.kind !== 'MEMBER')
      setPrompt({ ...next, step: 'quick', ...(data && { guest: guestProfile(data) }) });
    else if (options.notifyMember) setPrompt({ ...next, step: 'rejected' });
  }
  useSessionSync(
    (reason) => {
      if (reason === 'member-required') {
        // 後端已不當成會員，快取的身分是舊的，要重讀後才能判斷。
        if (me.data?.account.kind === 'MEMBER') void me.refetch();
        openLogin({ source: null, hint: identityCopy.memberRequired });
        return;
      }
      firstActor.current = 'changed';
      requestMenu(false);
      // null 是確認未登入。連續重讀尚無結果時沿用第一筆識別值。
      if (me.data !== undefined) remember(me.data && identify(me.data));
      const pending = active.current;
      if (pending?.step === 'awaiting') {
        // 第一輪通知已清掉寫入前的查詢。此後的核對失敗不能被下一輪通知略過。
        setPrompt({ ...pending, step: confirmationStep() });
      } else if (!pending && reason === 'expired') {
        setPrompt({ step: 'checking', entry: 'quick', source: null, hint: identityCopy.expired });
      } else if (pending?.step === 'checking' && pending.resume && pending.expected === undefined) {
        // 第一次查詢完成前已收到身分變更，沒有原身分可供核對。
        setPrompt({ step: 'changed', entry: pending.entry, source: pending.source });
      }
    },
    (current, ready) => {
      const pending = active.current;
      if (ready) {
        const first = firstActor.current;
        if (first === undefined) firstActor.current = current && identify(current);
        else if (first !== 'changed' && !sameActor(first, current)) firstActor.current = 'changed';
        remember(undefined);
      }
      // 合併通知時也要中止換人的操作。只有尚未開始正式核對時，舊查詢才與寫入結果無關。
      if (!pending || pending.step === 'awaiting') return;
      const { step, expected, resume, entry, source } = pending;
      if (step === 'checking' && expected !== undefined && !sameActor(expected, current)) {
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      if (step === 'checking' && !ready) return;
      if (
        step === 'checking' &&
        (!current || (pending.allowGuest && current.account.kind === 'GUEST'))
      ) {
        setPrompt({ ...pending, step: entry, ...(current && { guest: guestProfile(current) }) });
        return;
      }
      if (step === 'checking' && pending.notifyMember) {
        setPrompt({ ...pending, step: 'rejected' });
        return;
      }
      if (step === 'changed' || step === 'rejected') return;
      // 核對失敗後，其他分頁的登入或重新聚焦只能更新目前身分。原操作須由使用者明確重試。
      if (step === 'unconfirmed') {
        if (current && (!expected || !sameActor(expected, current)))
          setPrompt({ step: 'changed', entry, source });
        return;
      }
      if (step === 'characters') {
        if (!expected || !sameActor(expected, current))
          setPrompt({ step: 'changed', entry, source });
        return;
      }
      if (step === 'create' || (step !== 'checking' && !expected)) {
        const attempt = writing.current;
        if (!attempt?.observed && sameActor(expected ?? pending.guest ?? null, current)) return;
        // 重讀可能早於寫入回應。只暫存第一個可能的結果，建角時帳號必須不變。
        if (
          attempt &&
          current?.account.kind === attempt.kind &&
          (step !== 'create' || expected?.account.id === current.account.id) &&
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
      if (step !== 'checking' && expected && !sameActor(expected, current)) {
        setPrompt({ step: 'changed', entry, source });
        return;
      }
      // 下一輪通知尚在合併時，核對結果只能阻止接續，成功仍要等最新的身分。
      if (!ready) return;
      if (
        step !== 'checking' &&
        current.account.kind === 'MEMBER' &&
        (!current.character || pending.createdCharacter)
      ) {
        setPrompt({
          entry,
          source,
          resume,
          expected: identify(current),
          createdCharacter: pending.createdCharacter === true,
          step: current.character ? 'characters' : 'create',
        });
        return;
      }
      setPrompt(null);
      resume?.(current);
    },
    () => {
      const pending = active.current;
      if (pending?.step === 'confirming') setPrompt({ ...pending, step: 'unconfirmed' });
    },
  );

  const canRetry =
    prompt?.step !== 'awaiting' && online && me.fetchStatus === 'idle' && !retrySeconds;
  function confirmationStep() {
    // 先前的背景讀取可能已觸發限流，這時無法發出新的核對請求。
    return readMeState().limited ? 'unconfirmed' : 'confirming';
  }

  /** 目前身分仍與開啟表單時相同。讀取中或讀取失敗都不算。 */
  function sourceConfirmed() {
    const { data, ready } = readMeState();
    return ready && data !== undefined && sameActor(prompt?.guest ?? null, data);
  }

  function beginWrite(action: 'guest' | QuickIntent) {
    const step = action === 'guest' ? 'guest' : 'quick';
    if (prompt?.step !== step || active.current !== prompt || writing.current) return;
    if (!sourceConfirmed()) return;
    const attempt: WriteAttempt = {
      kind: step === 'guest' ? 'GUEST' : 'MEMBER',
    };
    writing.current = attempt;
    return (created?: Actor) => {
      // 已取消或換過表單的舊請求只負責通知重讀，不接續後來的操作。
      if (writing.current === attempt) {
        writing.current = null;
        const guest = action === 'register' && prompt.guest;
        const lostGuest =
          guest &&
          created &&
          (created.account.id !== guest.account.id ||
            (guest.character && created.character?.id !== guest.character.id));
        if (
          lostGuest ||
          (attempt.observed && (!created || !sameActor(attempt.observed, created))) ||
          (created && created.account.kind !== attempt.kind)
        ) {
          setPrompt({ step: 'changed', entry: prompt.entry, source: prompt.source });
        } else if (created) {
          setPrompt({ ...prompt, expected: identify(created), step: 'awaiting' });
        }
      }
      if (created) notifySessionChanged();
    };
  }
  function currentMember(step: 'create' | 'characters') {
    if (!prompt?.expected || prompt.step !== step || active.current !== prompt) return;
    const { data, ready } = readMeState();
    if (ready && data?.account.kind === 'MEMBER' && sameActor(prompt.expected, data)) return data;
  }

  function beginCharacter() {
    const member = currentMember('create');
    if (!member || member.character || !prompt || writing.current) return;
    const attempt: WriteAttempt = { kind: 'MEMBER' };
    writing.current = attempt;
    return (character?: Pick<NonNullable<Me['character']>, 'id'>) => {
      if (writing.current === attempt) {
        writing.current = null;
        const expected = character && identify({ account: member.account, character });
        if (attempt.observed && (!expected || !sameActor(attempt.observed, expected))) {
          setPrompt({ step: 'changed', entry: prompt.entry, source: prompt.source });
        } else if (expected) {
          setPrompt({ ...prompt, step: confirmationStep(), expected, createdCharacter: true });
        }
      }
      // 第一個角色由後端設為目前角色和主角色。重讀核對即可，不另送切換請求。
      if (character) refreshCharacters();
    };
  }

  const cancelSource = useCallback(
    (source: string) => {
      if (active.current?.source === source) setPrompt(null);
    },
    [setPrompt],
  );
  function request(
    resume?: Resume,
    entry: Entry = 'quick',
    source: string | null = null,
    returnTo?: string,
  ) {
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
    setPrompt({ step, entry, resume, source, expected, returnTo });
  }

  return {
    me,
    cancelSource,
    step: prompt?.step ?? 'closed',
    guest: prompt?.guest,
    creationAccount: prompt?.expected?.account.id,
    characterListMember:
      prompt?.step === 'characters' &&
      prompt.expected &&
      me.isSuccess &&
      me.fetchStatus === 'idle' &&
      me.data?.account.kind === 'MEMBER' &&
      sameActor(prompt.expected, me.data) &&
      readMeState().ready
        ? me.data
        : undefined,
    intent: prompt?.intent ?? 'login',
    returnTo: prompt?.returnTo,
    notice: prompt?.notice,
    hint: prompt?.hint,
    accountName: prompt?.accountName,
    title: prompt?.title,
    checkingTitle: prompt?.checkingTitle ?? identityCopy.checking,
    pinNotSent: () => {
      if (active.current || !me.data || readMeState().ready) return;
      setPrompt({
        step: 'checking',
        entry: 'quick',
        source: null,
        checkingTitle: pinCopy.notSent,
        expected: identify(me.data),
      });
    },
    sourceConfirmed,
    confirmingMember: prompt?.expected?.account.kind === 'MEMBER',
    request,
    openMembership: (intent: QuickIntent = 'login') => {
      if (me.data?.account.kind !== 'GUEST') return;
      request((current) => {
        setPrompt({
          step: 'quick',
          entry: 'quick',
          source: null,
          intent,
          guest: guestProfile(current),
        });
      });
    },
    openLogin,
    /** 綁定完成後要在會員選單顯示結果。這時選單可能還沒出現，不能直接展開。 */
    menuRequested,
    menuClosed: () => {
      requestMenu(false);
    },
    completeLink: () => {
      requestMenu(true);
    },
    /** 說明無法綁定或解除 Discord 的原因。帳號遭封禁時已被登出，說明仍須保留在畫面上。 */
    rejectLink: (notice: string, title = linkCopy.failedTitle) => {
      setPrompt({ step: 'rejected', entry: 'quick', source: null, title, notice });
    },
    /** 登入已由其他頁面完成。重讀身分核對後才結束，新會員接著建立角色。 */
    completeLogin: (actor: Actor) => {
      setPrompt({ step: 'awaiting', entry: 'quick', source: null, expected: identify(actor) });
      notifySessionChanged();
    },
    chooseGuest: () => {
      if (prompt?.step === 'quick' && !prompt.guest && active.current === prompt) {
        setPrompt({ ...prompt, step: 'guest' });
      }
    },
    openFirstCharacter: () => {
      if (me.data?.account.kind !== 'MEMBER') return;
      request((current) => {
        if (current.character) return;
        setPrompt({
          step: 'create',
          entry: 'quick',
          source: null,
          expected: identify(current),
        });
      });
    },
    beginCharacter,
    completeCharacters: () => {
      const current = currentMember('characters');
      if (!current) return;
      setPrompt(null);
      prompt?.resume?.(current);
    },
    cancel: () => {
      setPrompt(null);
    },
    beginGuest: () => beginWrite('guest'),
    beginQuick: (intent: QuickIntent) => beginWrite(intent),
    error: prompt?.step !== 'awaiting' && me.error ? errorMessage(me.error) : undefined,
    canRetry,
    retrySeconds,
    retry: () => {
      if (!canRetry || active.current !== prompt) return;
      if (prompt?.step === 'unconfirmed') setPrompt({ ...prompt, step: 'confirming' });
      void me.refetch();
    },
  };
}
