import { useEffect, useRef, useState } from 'react';

/** 離開房間卡後保留一小段時間，讓游標能移到右欄操作預覽。 */
const LEAVE_DELAY_MS = 300;

/** 桌機以游標或鍵盤焦點決定要預覽哪一間房。 */
export function useHoverPreview() {
  const [id, setId] = useState<string>();
  const timer = useRef<number>(undefined);

  function keep() {
    window.clearTimeout(timer.current);
  }
  function hide() {
    keep();
    setId(undefined);
  }

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (!id) return;
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') setId(undefined);
    }
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('keydown', close);
    };
  }, [id]);

  return {
    id,
    show: (next: string) => {
      keep();
      setId(next);
    },
    keep,
    hide,
    leave: () => {
      keep();
      timer.current = window.setTimeout(hide, LEAVE_DELAY_MS);
    },
  };
}
