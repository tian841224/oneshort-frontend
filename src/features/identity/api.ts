import type { components } from '../../contract/openapi.gen';
import { api, ApiError, withoutSessionEvents } from '../../shared/api';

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
