import { useEffect, useEffectEvent } from 'react';

const SHOWN_MS = 5000;

/** 暫時蓋在類型列上的提示，幾秒後自動消失，不影響版面。 */
export function LobbyNotice({ text, onEnd }: { text: string | undefined; onEnd: () => void }) {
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
    <div
      aria-live="polite"
      className="pointer-events-none absolute top-12.5 left-12.5 z-10 w-61.5 lg:top-14 lg:right-32 lg:left-auto lg:w-72.5 lg:max-w-[calc(100%-8rem)]"
    >
      {text && (
        <p className="grid min-h-11.5 place-items-center rounded-lg border border-accent bg-notice-box px-3 py-2 text-center font-bold text-notice shadow-[0_12px_32px_rgb(0_0_0/60%)] lg:min-h-12">
          {text}
        </p>
      )}
    </div>
  );
}
