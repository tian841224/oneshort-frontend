import type { components } from '../../contract/openapi.gen';

type Guest = components['schemas']['IdentityCreateGuestRequest'];
type Role = components['schemas']['IdentityCharacterResponse'];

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

/** 後端的角色清單仍包含已刪除的角色，這些角色停用且沒有代碼。 */
export function isDeletedRole(role: Pick<Role, 'is_active' | 'player_code'>) {
  return !role.is_active && !role.player_code;
}

/** 目前角色以外可以操作的角色，啟用中的在前。 */
export function otherRoles(roles: readonly Role[], current: string | undefined) {
  const others = roles.filter((role) => role.id !== current && !isDeletedRole(role));
  return [...others.filter((role) => role.is_active), ...others.filter((role) => !role.is_active)];
}

export function hasOtherActive(roles: readonly Role[], id: string) {
  return roles.some((role) => role.is_active && role.id !== id);
}

/** 登入後的返回位置只接受站內路徑，其他值回首頁。登入相關頁面也不接受，避免登入後又回到登入頁。 */
export function returnPath(value: unknown, origin: string) {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return '/';
  try {
    const url = new URL(value, origin);
    const path = url.pathname + url.search + url.hash;
    // 瀏覽器會略過換行和 tab，並收合 `/./`。解析後仍須再檢查來源與開頭。
    if (url.origin === origin && !/^\/(\/|auth\/)/i.test(path)) return path;
  } catch {
    // 無法解析的網址同樣回首頁。
  }
  return '/';
}

export function isDiscordUrl(value: string) {
  try {
    return new URL(value).origin === 'https://discord.com';
  } catch {
    return false;
  }
}
