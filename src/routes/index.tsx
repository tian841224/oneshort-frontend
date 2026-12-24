import { createFileRoute, useLocation, useRouter } from '@tanstack/react-router';
import { Lobby, lobbyFilters, lobbySearch } from '../features/party';

export const Route = createFileRoute('/')({
  validateSearch: lobbySearch,
  component: HomePage,
});

function HomePage() {
  const router = useRouter();
  const navigate = Route.useNavigate();
  const filters = lobbyFilters(Route.useSearch());
  const { partyPreview: openedId, partyClosed = false } = useLocation({
    select: ({ state }) => state,
  });
  function stay() {
    void navigate({ search: true, replace: true, resetScroll: false });
  }
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <Lobby
        filters={filters}
        onFilter={(search) => void navigate({ search })}
        openedId={openedId}
        onOpen={(partyPreview) =>
          void navigate({ search: true, state: { partyPreview }, resetScroll: false })
        }
        onBack={() => {
          router.history.back();
        }}
        onGone={stay}
        onEntered={(partyId) => {
          // 等待結果期間可能已經返回或離開大廳，以完成當下的位置為準。
          const { pathname, search, state } = router.state.location;
          if (pathname !== '/') return;
          void navigate({
            to: '/parties/$partyId',
            params: { partyId },
            state: { lobby: lobbyFilters(search) },
            // 手機從預覽進房時取代預覽，返回時直接回到列表。
            replace: state.partyPreview !== undefined,
          });
        }}
        roomClosed={partyClosed}
        onNoticeEnd={stay}
      />
    </>
  );
}
