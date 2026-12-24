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
  const openedId = useLocation({ select: ({ state }) => state.partyPreview });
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
        onGone={() => void navigate({ search: true, replace: true, resetScroll: false })}
      />
    </>
  );
}
