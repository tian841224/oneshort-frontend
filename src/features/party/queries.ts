import { usePages } from '../../shared/api';
import { getParties } from './api';
import type { LobbyFilters } from './rules';

export const partyKeys = {
  lists: () => ['party', 'list'] as const,
  list: (filters: LobbyFilters) => [...partyKeys.lists(), filters] as const,
};

export function useParties(filters: LobbyFilters) {
  return usePages(partyKeys.list(filters), (cursor, signal) => getParties(filters, cursor, signal));
}
