import { useState } from 'react';
import { errorMessage, keepsIdempotencyKey } from '../../../shared/api';
import { editCopy } from '../page-copy';
import { NotSent } from '../queries';

interface Attempt<Result> {
  /** resending 代表前一次沒收到結果，這次原樣重送。 */
  send: (resending: boolean) => Promise<Result>;
  /** 畫面在等待期間收起，看不出成功的結果時要說明的文字。 */
  done?: (result: Result) => string;
  /** 失敗的說明。回傳 undefined 代表已經標示在視窗的欄位。 */
  explain?: (error: unknown) => string | undefined;
  /** 不必再送出的失敗原因，例如對象已經離隊。視窗關閉，改在頁面說明。 */
  settled?: (error: unknown) => string | undefined;
  /**
   * 沒收到結果時只能原樣重送的操作才提供。回傳 true 代表後端擋下了這一次，
   * 仍不知道前一次的結果。
   */
  refused?: (error: unknown) => boolean;
  /** 成功後留在視窗，接著處理下一筆。 */
  stay?: boolean;
  /** 成功後離開這個畫面。 */
  leaves?: boolean;
}

interface State<Dialog> {
  account: string | null | undefined;
  dialog?: Dialog | undefined;
  pending?: boolean;
  /** 等待期間畫面已經收起。 */
  hidden?: boolean;
  /** 視窗開著時顯示在視窗，其他時候顯示在頁面。 */
  text?: string | undefined;
  /** 沒收到結果的送出，後端可能已經完成。 */
  unsettled?: Attempt<unknown> | undefined;
  /** 離開這個畫面的操作已經送出。done 代表成功。 */
  leaving?: 'sending' | 'done' | undefined;
}

/**
 * 頁面上的操作視窗與送出的結果，一次一個。由頁面保存，視窗隨房間收起後仍會說明結果。
 * visible 回傳房間目前是否還能顯示。操作本身可能已經使房間收起，畫面還來不及更新。
 */
export function useOperation<Dialog>(
  account: string | null | undefined,
  visible: () => boolean = () => true,
) {
  const [saved, setState] = useState<State<Dialog>>({ account });
  // 重新確認身分期間保留結果，確認換人後才丟棄。
  const changed = account !== undefined && saved.account !== account;
  const state: State<Dialog> = changed ? { account } : saved;
  if (changed) setState(state);

  function update(change: (current: State<Dialog>) => Omit<State<Dialog>, 'account'>) {
    setState((current) =>
      current.account === state.account
        ? { ...change(current), account: current.account }
        : current,
    );
  }

  /** 視窗要關閉的原因。重送時只知道這一次沒有成功，不能說成沒有送出。 */
  function reasonOf(
    error: unknown,
    resending: boolean,
    { settled, refused }: Pick<Attempt<unknown>, 'settled' | 'refused'>,
  ) {
    if (error instanceof NotSent) {
      if (error.recoverable) return undefined;
      return resending ? editCopy.interrupted(false) : error.message;
    }
    if (resending && refused?.(error) && !visible()) return editCopy.interrupted(false);
    return settled?.(error);
  }

  /** 回傳是否成功。 */
  async function run<Result>(attempt: Attempt<Result>) {
    const { send, done, explain = errorMessage, refused, stay, leaves } = attempt;
    const resending = state.unsettled !== undefined;
    update(({ dialog, unsettled }) => ({
      dialog,
      unsettled,
      pending: true,
    }));
    try {
      const result = await send(resending);
      const gone = !visible();
      update(({ dialog, hidden }) => ({
        dialog: stay && !gone ? dialog : undefined,
        text: gone || hidden ? done?.(result) : undefined,
        leaving: leaves ? 'done' : undefined,
      }));
      return true;
    } catch (error) {
      const reason = reasonOf(error, resending, attempt);
      const closes = reason !== undefined || !visible();
      const text = reason ?? (error instanceof NotSent ? error.message : explain(error));
      update(({ dialog, unsettled }) => {
        if (closes || !dialog) return { text: text ?? errorMessage(error) };
        // 還沒送出或被擋下時，不改變前一次送出的狀態。
        const kept = !refused || refused(error) || error instanceof NotSent;
        const resend = keepsIdempotencyKey(error) ? (attempt as Attempt<unknown>) : undefined;
        return { dialog, text, unsettled: kept ? unsettled : resend };
      });
      return false;
    }
  }

  return {
    ...state,
    run,
    /** 核對帳號期間仍要接收房間更新，真正送出後才交由操作結果決定去向。 */
    onLeaving: () => {
      update((current) => ({ ...current, leaving: 'sending' }));
    },
    /** 等待結果時不開啟其他視窗。 */
    open: (dialog: Dialog) => {
      update((current) => (current.pending ? current : { dialog }));
    },
    close: () => {
      update(({ pending = false, leaving }) => ({ pending, leaving }));
    },
    clear: () => {
      update((current) => ({ ...current, text: undefined }));
    },
    /** 只關閉指定的視窗並說明原因。 */
    dismiss: (dialog: Dialog, text: string) => {
      update((current) => (current.dialog === dialog ? { text } : current));
    },
    /** 視窗隨畫面收起。還沒送出時說明 text，已送出時等結果再說明。 */
    hide: (text?: string) => {
      update(({ pending, leaving, text: previous }) =>
        pending ? { pending, leaving, hidden: true } : { text: text ?? previous },
      );
    },
  };
}

/** 視窗用來送出並顯示結果的部分。 */
export type Operation = Pick<
  ReturnType<typeof useOperation<unknown>>,
  'run' | 'close' | 'pending' | 'text' | 'unsettled'
>;
