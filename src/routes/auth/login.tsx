import {
  createFileRoute,
  type HistoryState,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { LoginPage, returnPath } from '../../features/identity';

export const Route = createFileRoute('/auth/login')({
  validateSearch: (search: Record<string, unknown>): { returnTo?: string | undefined } => {
    const returnTo = returnPath(search.returnTo, window.location.origin);
    // 路由會保留驗證結果沒有列出的原始參數。無效值須明確覆寫，不能只省略。
    return { returnTo: returnTo === '/' ? undefined : returnTo };
  },
  component: Login,
});

function Login() {
  const router = useRouter();
  const { returnTo = '/' } = Route.useSearch();
  const failure = useRouterState({ select: ({ location }) => location.state.discordFailure });
  return (
    <LoginPage
      failure={failure}
      returnTo={returnTo}
      onRead={() => {
        router.history.replace(router.history.location.href);
      }}
      onLeave={() => {
        router.history.replace(returnTo, { fromLogin: true } satisfies HistoryState);
      }}
    />
  );
}
