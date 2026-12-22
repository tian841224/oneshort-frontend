import type { components } from '../../contract/openapi.gen';
import { api, ApiError, NetworkError, withoutSessionEvents } from '../../shared/api';

export async function getMe(signal: AbortSignal) {
  try {
    const { data } = await api.GET('/me', { signal, middleware: [withoutSessionEvents] });
    if (!data) throw new Error('目前身分缺少回應內容');
    return data;
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      error.code === 'ACCESS_SESSION_REQUIRED'
    ) {
      return null;
    }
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

export async function getCharacters(signal: AbortSignal) {
  const { data } = await api.GET('/me/characters', { signal });
  if (!data) throw new Error('角色清單缺少回應內容');
  return data.items;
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
