import type { components } from '../../contract/openapi.gen';

type Guest = components['schemas']['IdentityCreateGuestRequest'];

export function loginAccount(raw: string) {
  const account = raw.trim();
  // 先檢查半形英數，以免大小寫轉換把其他字元變成合法的英文字母。
  return /^[a-zA-Z0-9]{4,16}$/.test(account) ? account.toUpperCase() : null;
}

export function playerCode(raw: string) {
  const code = raw.trim();
  return /^[a-zA-Z0-9]{6,8}$/.test(code) ? code.toUpperCase() : null;
}

export function isPin(value: string) {
  return /^[0-9]{4,6}$/.test(value);
}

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
