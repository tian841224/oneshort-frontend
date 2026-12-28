import { useQuery } from '@tanstack/react-query';
import { usePages } from '../../shared/api';
import { getOnlineCharacters, getOnlineCount } from './api';
import type { OnlineFilters } from './rules';

export const statsKeys = {
  online: () => ['stats', 'online'] as const,
  allCharacters: () => ['stats', 'online-characters'] as const,
  characters: (filters: OnlineFilters) => [...statsKeys.allCharacters(), filters] as const,
};

export function useOnlineCount() {
  return useQuery({
    queryKey: statsKeys.online(),
    queryFn: ({ signal }) => getOnlineCount(signal),
  });
}

export function useOnlineCharacters(filters: OnlineFilters) {
  return usePages(statsKeys.characters(filters), (cursor, signal) =>
    getOnlineCharacters(filters, cursor, signal),
  );
}
