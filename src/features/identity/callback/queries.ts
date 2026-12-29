import { useQueryClient } from '@tanstack/react-query';
import { rememberLimit, useRetryAt, useSecretMutation } from '../../../shared/api';
import { identityKeys, isUncertain, notifyBanned, saveMe } from '../queries';
import { completeDiscordLogin, linkDiscord, upgradeWithDiscord } from './api';

/** Discord 的各種請求共用同一個限流倒數。 */
function useDiscordExchange<Body, Result>(exchange: (body: Body) => Promise<Result>) {
  const client = useQueryClient();
  const send = useSecretMutation(exchange);
  return async (body: Body) => {
    try {
      return await send(body);
    } catch (error) {
      rememberLimit(client, identityKeys.discordRetryAt(), error);
      throw error;
    }
  };
}

export function useDiscordCallback() {
  return useDiscordExchange(completeDiscordLogin);
}

export function useDiscordUpgrade() {
  const retryAt = useRetryAt(identityKeys.discordRetryAt());
  return { upgrade: useDiscordExchange(upgradeWithDiscord), retryAt };
}

export function useLinkDiscord() {
  const client = useQueryClient();
  // 授權碼只能用一次，每次授權都是新的操作，不沿用冪等鍵。
  const send = useDiscordExchange((body: Parameters<typeof linkDiscord>[0]) =>
    linkDiscord(body, crypto.randomUUID()),
  );
  return async (body: Parameters<typeof linkDiscord>[0]) => {
    try {
      const login_methods = await send(body);
      saveMe(client, (me) => ({ ...me, login_methods }));
    } catch (error) {
      notifyBanned(error);
      // 可能已經綁定。重讀後由選單顯示實際狀態。
      if (isUncertain(error)) void client.invalidateQueries({ queryKey: identityKeys.me() });
      throw error;
    }
  };
}
