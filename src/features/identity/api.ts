import type { components } from '../../contract/openapi.gen';
import {
  api,
  ApiError,
  asBackgroundWrite,
  asUserAction,
  NetworkError,
  withoutSessionEvents,
} from '../../shared/api';

function isSignedOut(error: unknown) {
  return (
    error instanceof ApiError && error.status === 401 && error.code === 'ACCESS_SESSION_REQUIRED'
  );
}

export async function getMe(signal: AbortSignal) {
  try {
    const { data } = await api.GET('/me', { signal, middleware: [withoutSessionEvents] });
    if (!data) throw new Error('目前身分缺少回應內容');
    return data;
  } catch (error) {
    if (isSignedOut(error)) return null;
    throw error;
  }
}

export async function createGuest(body: components['schemas']['IdentityCreateGuestRequest']) {
  const { data } = await api.POST('/guest-sessions', { body });
  if (!data) throw new Error('建立訪客缺少回應內容');
  return data;
}

export async function getQuickStatus(accountName: string, signal: AbortSignal) {
  const { data } = await api.GET('/auth/quick-login/status', {
    params: { query: { account_name: accountName } },
    signal,
    cache: 'no-store',
  });
  if (data?.account_name !== accountName) throw new Error('快速登入的帳號與查詢不符');
  return data.status;
}

export async function quickLogin(body: components['schemas']['IdentityQuickLoginRequest']) {
  const { data } = await api.POST('/auth/quick-login', { body });
  if (!data) throw new Error('快速登入缺少回應內容');
  return data;
}

export async function getDiscordAuthorizeUrl(intent: 'login' | 'link') {
  const { data } = await api.GET('/auth/discord/authorize', {
    params: { query: { intent } },
    cache: 'no-store',
    middleware: [asUserAction],
  });
  if (!data) throw new Error('Discord 授權缺少回應內容');
  return data.authorize_url;
}

export async function completeDiscordLogin(query: { code: string; state: string }) {
  const { data } = await api.GET('/auth/discord/callback', {
    params: { query },
    cache: 'no-store',
  });
  if (!data) throw new Error('Discord 登入缺少回應內容');
  return data;
}

export async function upgradeWithDiscord(
  body: components['schemas']['IdentityDiscordUpgradeRequest'],
) {
  const { data } = await api.POST('/auth/discord/upgrade', { body });
  if (!data) throw new Error('Discord 升級缺少回應內容');
  return data;
}

export async function linkDiscord(
  body: components['schemas']['IdentityLinkDiscordRequest'],
  key: string,
) {
  const { data } = await api.POST('/me/identities/discord', {
    params: { header: { 'Idempotency-Key': key } },
    body,
  });
  if (!data) throw new Error('綁定 Discord 缺少回應內容');
  return data.login_methods;
}

export async function unlinkDiscord(key: string) {
  await api.DELETE('/me/identities/discord', {
    params: { header: { 'Idempotency-Key': key } },
  });
}

export async function logout() {
  try {
    // 身分已失效等於已登出，只重讀身分，不要求重新登入。
    await api.POST('/auth/logout', { middleware: [asBackgroundWrite] });
  } catch (error) {
    if (!isSignedOut(error)) throw error;
  }
}

export async function updatePin(body: components['schemas']['IdentityUpdatePINRequest']) {
  await api.PUT('/me/pin', { body });
}

export async function getCharacters(signal: AbortSignal) {
  const { data } = await api.GET('/me/characters', { signal });
  if (!data) throw new Error('角色清單缺少回應內容');
  return data.items;
}

export async function updateCharacter(
  id: string,
  body: components['schemas']['IdentityUpdateCharacterRequest'],
  key: string,
) {
  const { data } = await api.PATCH('/me/characters/{characterId}', {
    params: { path: { characterId: id }, header: { 'Idempotency-Key': key } },
    body,
  });
  if (!data) throw new Error('編輯角色缺少回應內容');
  return data;
}

export async function deleteCharacter(id: string, key: string) {
  await api.DELETE('/me/characters/{characterId}', {
    params: { path: { characterId: id }, header: { 'Idempotency-Key': key } },
  });
}

export async function switchCharacter(id: string, key: string) {
  const { data } = await api.PATCH('/me/session', {
    params: { header: { 'Idempotency-Key': key } },
    body: { current_character_id: id },
  });
  if (!data) throw new Error('切換角色缺少回應內容');
  return data.character;
}

export async function createCharacter(
  body: components['schemas']['IdentityCreateCharacterRequest'],
  key: string,
) {
  try {
    const { data } = await api.POST('/me/characters', {
      params: { header: { 'Idempotency-Key': key } },
      body,
    });
    if (!data) throw new NetworkError(new Error('建立角色缺少回應內容'));
    return data;
  } catch (error) {
    // openapi-fetch 在 middleware 之後才讀取成功回應。本文中斷或不完整時，角色可能已建立，重試須沿用原鍵。
    if (error instanceof TypeError || error instanceof SyntaxError) throw new NetworkError(error);
    throw error;
  }
}
