import { type Query, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../shared/api';
import { getJobClasses, getMaps, getRaidTargets } from './api';

const catalogOptions = {
  staleTime: 5 * 60 * 1000,
  // 三個固定查詢隨 QueryClient 保留，避免卸載後遺失超過五分鐘的 Retry-After。
  gcTime: Infinity,
  enabled: ({ state }: Pick<Query, 'state'>) => {
    const { error, errorUpdatedAt } = state;
    if (!(error instanceof ApiError) || error.status !== 429 || !error.retryAfterSeconds) {
      return true;
    }
    return Date.now() >= errorUpdatedAt + error.retryAfterSeconds * 1000;
  },
};

export const catalogKeys = {
  jobClasses: () => ['catalog', 'job-classes'] as const,
  maps: () => ['catalog', 'maps'] as const,
  raidTargets: () => ['catalog', 'raid-targets'] as const,
};

export function useJobClasses(enabled = true) {
  return useQuery({
    queryKey: catalogKeys.jobClasses(),
    ...catalogOptions,
    enabled: enabled && catalogOptions.enabled,
    queryFn: ({ signal }) => getJobClasses(signal),
  });
}

export function useMaps() {
  return useQuery({
    queryKey: catalogKeys.maps(),
    ...catalogOptions,
    queryFn: ({ signal }) => getMaps(signal),
  });
}

export function useRaidTargets() {
  return useQuery({
    queryKey: catalogKeys.raidTargets(),
    ...catalogOptions,
    queryFn: ({ signal }) => getRaidTargets(signal),
  });
}
