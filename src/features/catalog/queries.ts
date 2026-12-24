import { useQuery } from '@tanstack/react-query';
import { canRead } from '../../shared/api';
import { getJobClasses, getMaps, getRaidTargets } from './api';

const catalogOptions = {
  staleTime: 5 * 60 * 1000,
  // 三個固定查詢隨 QueryClient 保留，避免卸載後遺失超過五分鐘的 Retry-After。
  gcTime: Infinity,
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
    enabled: enabled && canRead,
    queryFn: ({ signal }) => getJobClasses(signal),
  });
}

export function useMaps(enabled = true) {
  return useQuery({
    queryKey: catalogKeys.maps(),
    ...catalogOptions,
    enabled: enabled && canRead,
    queryFn: ({ signal }) => getMaps(signal),
  });
}

export function useRaidTargets() {
  return useQuery({
    queryKey: catalogKeys.raidTargets(),
    ...catalogOptions,
    enabled: canRead,
    queryFn: ({ signal }) => getRaidTargets(signal),
  });
}
