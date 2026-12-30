import { Send } from 'lucide-react';
import { useRef, type RefObject } from 'react';
import { useOnline } from '../../../shared/ui/connectivity';
import { chatCopy as copy } from '../copy';

export function Composer({
  input,
  label,
  guildTitle,
  draft,
  error,
  seconds,
  ready,
  onChange,
  onSend,
}: {
  input: RefObject<HTMLInputElement | null>;
  label: string;
  guildTitle: string | undefined;
  draft: string;
  error: string | undefined;
  /** 傳送太頻繁時，還要等幾秒才能再輸入與送出。 */
  seconds: number;
  ready: boolean;
  onChange: (text: string) => void;
  onSend: () => void;
}) {
  const online = useOnline();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const locked = seconds > 0;
  const control = {
    'aria-label': label,
    autoComplete: 'off',
    readOnly: locked,
    value: locked ? copy.limitedFor(seconds) : draft,
    className:
      'h-11 min-w-0 flex-1 bg-transparent text-md outline-none placeholder:text-md placeholder:text-muted max-lg:focus:text-base ' +
      (locked ? 'text-danger' : 'text-title'),
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // 按下送出鈕後焦點回到輸入框，手機的鍵盤不會收起。開啟登入視窗時由視窗接手焦點。
        if (locked || !online || !ready) return;
        (textarea.current ?? input.current)?.focus();
        onSend();
      }}
    >
      {error && (
        <p role="alert" className="mb-2 text-sm leading-5.5 text-danger">
          {error}
        </p>
      )}
      {locked && (
        <p role="status" className="sr-only">
          {copy.limited}
        </p>
      )}
      <div className="flex items-center gap-2 rounded-row bg-secondary py-0.75 pr-0.75 pl-3.75 has-[:is(input,textarea):focus-visible]:outline-3 has-[:is(input,textarea):focus-visible]:outline-accent">
        {guildTitle !== undefined ? (
          <textarea
            {...control}
            ref={textarea}
            placeholder={copy.guildPlaceholder(guildTitle)}
            rows={1}
            className={control.className + ' resize-none py-2.5 leading-6'}
            onChange={({ target }) => {
              onChange(target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
        ) : (
          <input
            {...control}
            ref={input}
            placeholder={label + '…'}
            enterKeyHint="send"
            onChange={({ target }) => {
              onChange(target.value);
            }}
          />
        )}
        <button
          type="submit"
          aria-label={copy.send}
          disabled={locked || !online || !ready}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-accent disabled:text-muted"
        >
          <Send size={20} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
