import { useQuery } from '@tanstack/react-query';
import { getOnlineCount } from './api';

export const statsKeys = {
  online: () => ['stats', 'online'] as const,
};

export function useOnlineCount() {
  return useQuery({
    queryKey: statsKeys.online(),
    queryFn: ({ signal }) => getOnlineCount(signal),
  });
}
