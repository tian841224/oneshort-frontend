import { createFileRoute, useLocation, useRouter } from '@tanstack/react-router';
import { Lobby, lobbyFilters, lobbySearch, useEnterParty } from '../features/party';

export const Route = createFileRoute('/')({
  validateSearch: lobbySearch,
  component: HomePage,
});

function HomePage() {
  const router = useRouter();
  const navigate = Route.useNavigate();
  const enterParty = useEnterParty();
  const filters = lobbyFilters(Route.useSearch());
  const { partyPreview: openedId, partyBlocked } = useLocation({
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
          if (router.state.location.pathname === '/') enterParty(partyId);
        }}
        blocked={partyBlocked}
        onBlockedRead={stay}
      />
    </>
  );
}
