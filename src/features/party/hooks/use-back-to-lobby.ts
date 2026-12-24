import { useRouter } from '@tanstack/react-router';

/** 從房間頁回到大廳。由大廳進入時用返回，保留篩選與捲動位置。不在房間頁時不做任何事。 */
export function useBackToLobby() {
  const router = useRouter();
  return () => {
    const { pathname, state } = router.state.location;
    if (!pathname.startsWith('/parties/')) return;
    if (state.lobby) router.history.back();
    else void router.navigate({ to: '/' });
  };
}
