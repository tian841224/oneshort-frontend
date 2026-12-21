import type { components } from '../../contract/openapi.gen';

type Guest = components['schemas']['IdentityCreateGuestRequest'];

export function isGuestName(name: Guest['name']) {
  return name.trim() !== '' && Array.from(name).length <= 20;
}

export function isGuestJob(
  id: Guest['job_class_id'],
  jobs: readonly components['schemas']['CatalogJobClassItem'][],
) {
  return jobs.some((job) => job.id === id);
}

export function isGuestLevel(level: Guest['level']) {
  return Number.isInteger(level) && level >= 1 && level <= 200;
}
