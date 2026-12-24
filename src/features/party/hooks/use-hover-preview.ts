import { useEffect, useEffectEvent, useRef, useState } from 'react';

/** 離開房間卡後保留一小段時間，讓游標能移到右欄操作預覽。 */
const LEAVE_DELAY_MS = 300;

/**
 * 桌機以游標或鍵盤焦點決定要預覽哪一間房。
 * onChange 在使用者換一間或收起時呼叫。
 */
export function useHoverPreview({
  busy,
  pinned,
  onChange,
}: {
  /** 正在處理預覽中的操作，不能收起或換成另一間。 */
  busy: boolean;
  /** 游標離開也不收起，使用者仍可自行收起。 */
  pinned: boolean;
  onChange: () => void;
}) {
  /** entered 是按 Enter 進入預覽的房間卡與次數，收起時把焦點還給它。 */
  const [current, setCurrent] = useState<{
    id: string;
    entered?: { card: HTMLElement; count: number };
  }>();
  const timer = useRef<number>(undefined);
  const returning = useRef(false);

  function keep() {
    window.clearTimeout(timer.current);
  }
  function hide() {
    keep();
    setCurrent(undefined);
  }
  function close() {
    hide();
    onChange();
    returning.current = true;
    current?.entered?.card.focus({ preventScroll: true });
    returning.current = false;
  }

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );
  const open = current !== undefined;
  const closeByKey = useEffectEvent((event: KeyboardEvent) => {
    // 視窗開啟時，Esc 只關閉視窗。
    if (event.key === 'Escape' && !busy) close();
  });
  useEffect(() => {
    if (!open) return;
    window.addEventListener('keydown', closeByKey);
    return () => {
      window.removeEventListener('keydown', closeByKey);
    };
  }, [open]);

  return {
    id: current?.id,
    /** 以鍵盤進入預覽的次數。每次增加，焦點都要移到預覽內。 */
    entered: current?.entered?.count,
    show: (id: string) => {
      // 焦點還給房間卡時不重新打開。
      if (returning.current || busy) return;
      keep();
      if (id === current?.id) return;
      setCurrent({ id });
      onChange();
    },
    enter: (id: string, card: HTMLElement) => {
      if (busy) return;
      keep();
      setCurrent({ id, entered: { card, count: (current?.entered?.count ?? 0) + 1 } });
    },
    keep,
    hide,
    close,
    leave: () => {
      keep();
      if (busy || pinned) return;
      timer.current = window.setTimeout(() => {
        hide();
        onChange();
      }, LEAVE_DELAY_MS);
    },
  };
}
