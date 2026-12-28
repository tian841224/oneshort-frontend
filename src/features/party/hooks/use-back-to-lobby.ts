import { useRouter } from '@tanstack/react-router';

/** 從房間頁或隊伍頁回到大廳。由大廳進入時用返回，保留篩選與捲動位置。在其他頁面時不做任何事。 */
export function useBackToLobby() {
  const router = useRouter();
  return () => {
    const { pathname, state } = router.state.location;
    if (!/^\/(parties|me)\//.test(pathname)) return;
    if (state.lobby) router.history.back();
    else void router.navigate({ to: '/' });
  };
}
