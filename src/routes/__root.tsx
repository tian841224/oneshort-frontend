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
  const section = useRouterState({
    select: ({ matches }) =>
      matches.some(({ routeId }) => routeId === '/_mine')
        ? ('隊伍' as const)
        : matches.some(({ routeId }) => routeId.startsWith('/guilds/'))
          ? ('公會' as const)
          : ('房間' as const),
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
        section={section}
        onRooms={backToLobby}
        onParties={() => void navigate({ to: '/me/parties' })}
        onGuilds={() => void navigate({ to: '/guilds' })}
        notifications={(props) => <Notifications {...props} />}
        panel={(props) => <CommunityPanel {...props} />}
      >
        <Outlet />
      </AppShell>
      <IdlePrompt />
    </IdentityProvider>
  );
}
