import { createFileRoute, notFound, useLocation } from '@tanstack/react-router';
import { isPartyId, RoomPage, useBackToLobby } from '../../features/party';

export const Route = createFileRoute('/parties/$partyId')({
  beforeLoad: ({ params }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router 以丟出 notFound() 顯示 404。
    if (!isPartyId(params.partyId)) throw notFound();
  },
  component: PartyPage,
});

function PartyPage() {
  const { partyId } = Route.useParams();
  const navigate = Route.useNavigate();
  const filters = useLocation({ select: ({ state }) => state.lobby });
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <RoomPage
        key={partyId}
        partyId={partyId}
        onBack={useBackToLobby()}
        onClosed={() =>
          void navigate({
            to: '/',
            search: filters ?? {},
            state: { partyClosed: true },
            replace: true,
          })
        }
      />
    </>
  );
}
