import { type RefObject, useEffect, useEffectEvent } from 'react';

/** active 期間按下 root 以外的地方，或焦點移到外面時呼叫 onOutside，用來收合展開的內容。 */
export function useOutside(
  root: RefObject<HTMLElement | null>,
  active: boolean,
  onOutside: (target: Element, event: Event) => void,
) {
  const notify = useEffectEvent((event: Event) => {
    if (event.target instanceof Element && !root.current?.contains(event.target))
      onOutside(event.target, event);
  });
  useEffect(() => {
    if (!active) return;
    function outside(event: Event) {
      notify(event);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [active]);
}
