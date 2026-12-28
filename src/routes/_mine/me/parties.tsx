import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_mine/me/parties')({
  // 不認得的值當成我的隊伍。
  validateSearch: ({ view }): { view?: 'history' } => (view === 'history' ? { view } : {}),
});
