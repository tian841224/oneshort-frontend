import { createFileRoute, notFound, useLocation, useRouter } from '@tanstack/react-router';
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
  const { history } = useRouter();
  const navigate = Route.useNavigate();
  const {
    lobby: filters,
    partyHistory,
    fromLogin = false,
  } = useLocation({ select: ({ state }) => state });
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <RoomPage
        key={partyId}
        partyId={partyId}
        returned={fromLogin}
        onReturnedRead={() => {
          history.replace(history.location.href);
        }}
        onBack={useBackToLobby()}
        onHistory={() => {
          if (partyHistory) history.back();
          else void navigate({ to: '/me/parties', search: { view: 'history' } });
        }}
        onBlocked={(reason) =>
          void navigate({
            to: '/',
            search: filters ?? {},
            state: { partyBlocked: { id: partyId, reason } },
            replace: true,
          })
        }
      />
    </>
  );
}
