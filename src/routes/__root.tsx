import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { AppShell } from '../shared/ui/app-shell';
import { StatusPage } from '../shared/ui/status-page';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <StatusPage missing />,
  errorComponent: () => <StatusPage />,
});

function RootLayout() {
  const notFound = useRouterState({
    select: (state) =>
      state.matches.length === 1 || state.matches.some((match) => match.status === 'notFound'),
  });
  if (notFound) return <Outlet />;
  return (
    <AppShell
      panel={
        <>
          <h2 className="text-xl font-bold text-title">大廳聊天</h2>
          <p className="mt-4 text-md text-muted">尚無聊天訊息</p>
        </>
      }
    >
      <Outlet />
    </AppShell>
  );
}
