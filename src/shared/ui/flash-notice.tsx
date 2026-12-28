import { useEffect, useEffectEvent } from 'react';

const SHOWN_MS = 5000;

/** 暫時蓋在內容上的提示，幾秒後自動消失，不影響版面。位置與寬度由 className 決定。 */
export function FlashNotice({
  text,
  onEnd,
  className,
}: {
  text: string | undefined;
  onEnd: () => void;
  className: string;
}) {
  const end = useEffectEvent(onEnd);
  useEffect(() => {
    if (!text) return;
    const timer = window.setTimeout(() => {
      end();
    }, SHOWN_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [text]);
  return (
    <div aria-live="polite" className={'pointer-events-none absolute z-10 ' + className}>
      {text && (
        <p className="grid min-h-11.5 place-items-center rounded-lg border border-accent bg-notice-box px-3 py-2 text-center font-bold text-notice shadow-[0_12px_32px_rgb(0_0_0/60%)] lg:min-h-12">
          {text}
        </p>
      )}
    </div>
  );
}
