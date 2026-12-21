import { useCallback, useSyncExternalStore } from 'react';

export function useRetrySeconds(deadline: number) {
  const subscribe = useCallback(
    (notify: () => void) => {
      let timer: number | undefined;
      function schedule() {
        const ms = deadline - Date.now();
        if (ms > 0) {
          timer = window.setTimeout(
            () => {
              notify();
              schedule();
            },
            ms % 1000 || 1000,
          );
        }
      }
      schedule();
      return () => {
        window.clearTimeout(timer);
      };
    },
    [deadline],
  );
  return useSyncExternalStore(subscribe, () =>
    Math.max(0, Math.ceil((deadline - Date.now()) / 1000)),
  );
}
