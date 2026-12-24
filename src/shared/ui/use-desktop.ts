import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void) {
  window.addEventListener('resize', listener);
  return () => {
    window.removeEventListener('resize', listener);
  };
}

/** 寬度是否為桌機版面，與樣式的 lg 斷點相同。 */
export function useIsDesktop() {
  return useSyncExternalStore(subscribe, () => window.innerWidth >= 1024);
}
