import { Send } from 'lucide-react';
import type { RefObject } from 'react';
import { useOnline } from '../../../shared/ui/connectivity';
import { chatCopy as copy } from '../copy';

export function Composer({
  input,
  label,
  draft,
  error,
  seconds,
  ready,
  onChange,
  onSend,
}: {
  input: RefObject<HTMLInputElement | null>;
  label: string;
  draft: string;
  error: string | undefined;
  /** 傳送太頻繁時，還要等幾秒才能再輸入與送出。 */
  seconds: number;
  ready: boolean;
  onChange: (text: string) => void;
  onSend: () => void;
}) {
  const online = useOnline();
  const locked = seconds > 0;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // 按下送出鈕後焦點回到輸入框，手機的鍵盤不會收起。開啟登入視窗時由視窗接手焦點。
        input.current?.focus();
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
      <div className="flex items-center gap-2 rounded-row bg-secondary py-0.75 pr-0.75 pl-3.75 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-accent">
        <input
          ref={input}
          aria-label={label}
          placeholder={label + '…'}
          autoComplete="off"
          enterKeyHint="send"
          // 以唯讀鎖定，倒數結束後焦點仍在輸入框。
          readOnly={locked}
          value={locked ? copy.limitedFor(seconds) : draft}
          onChange={({ target }) => {
            onChange(target.value);
          }}
          className={
            'h-11 min-w-0 flex-1 bg-transparent text-md outline-none placeholder:text-md placeholder:text-muted max-lg:focus:text-base ' +
            (locked ? 'text-danger' : 'text-title')
          }
        />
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
