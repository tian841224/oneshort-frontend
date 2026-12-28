import { createRootRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { IdentityEntry, IdentityProvider } from '../features/identity';
import { IdlePrompt, useBackToLobby } from '../features/party';
import { OnlineCount } from '../features/stats';
import { useRealtimeConnection } from '../shared/realtime';
import { AppShell } from '../shared/ui/app-shell';
import { StatusPage } from '../shared/ui/status-page';
import { CommunityPanel } from './-community-panel';
import { Notifications } from './-notifications';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <StatusPage missing />,
  errorComponent: () => <StatusPage />,
});

function RootLayout() {
  useRealtimeConnection();
  const backToLobby = useBackToLobby();
  const navigate = useNavigate();
  const inParties = useRouterState({
    select: ({ matches }) => matches.some(({ routeId }) => routeId === '/_mine'),
  });
  const notFound = useRouterState({
    select: (state) =>
      state.matches.length === 1 || state.matches.some((match) => match.status === 'notFound'),
  });
  if (notFound) return <Outlet />;
  return (
    <IdentityProvider>
      <AppShell
        account={<IdentityEntry />}
        status={<OnlineCount />}
        inParties={inParties}
        onRooms={backToLobby}
        onParties={() => void navigate({ to: '/me/parties' })}
        notifications={(props) => <Notifications {...props} />}
        panel={(props) => <CommunityPanel {...props} />}
      >
        <Outlet />
      </AppShell>
      <IdlePrompt />
    </IdentityProvider>
  );
}
