import type { components } from '../../../contract/openapi.gen';
import { api, withSessionLock } from '../../../shared/api';

export async function completeDiscordLogin(query: { code: string; state: string }) {
  const { data } = await withSessionLock(() =>
    api.GET('/auth/discord/callback', {
      params: { query },
      cache: 'no-store',
    }),
  );
  if (!data) throw new Error('Discord 登入缺少回應內容');
  return data;
}

export async function upgradeWithDiscord(
  body: components['schemas']['IdentityDiscordUpgradeRequest'],
) {
  const { data } = await withSessionLock(() => api.POST('/auth/discord/upgrade', { body }));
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
