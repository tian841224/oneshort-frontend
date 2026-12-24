import { createFileRoute, type HistoryState, useRouter } from '@tanstack/react-router';
import { DiscordCallback } from '../../../features/identity';

export const Route = createFileRoute('/auth/discord/callback')({
  component: Callback,
});

function Callback() {
  const router = useRouter();
  const navigate = Route.useNavigate();
  const { history } = router;
  return (
    <DiscordCallback
      search={history.location.search}
      onRead={() => {
        history.replace(history.location.pathname);
      }}
      onLeave={(returnTo) => {
        history.replace(returnTo, { fromLogin: true } satisfies HistoryState);
      }}
      onFailed={(discordFailure, returnTo) => {
        void navigate({
          to: '/auth/login',
          search: returnTo === '/' ? {} : { returnTo },
          state: { discordFailure },
          replace: true,
        });
      }}
    />
  );
}
