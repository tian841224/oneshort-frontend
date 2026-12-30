import { useMyGuilds } from './queries';

export function useChatGuilds(account: string | undefined, confirmed: boolean) {
  const mine = useMyGuilds(account, confirmed);

  return {
    guilds: (mine.state?.data ?? []).map(({ id, name, joined_at }) => ({
      id,
      title: name,
      joinedAt: joined_at,
    })),
    guildsConfirmed: confirmed && mine.state?.status === 'success' && mine.isFetchedAfterMount,
    guildsChecking: mine.checking,
    guildError: confirmed && mine.isError ? mine : undefined,
    onGuildAccessLost: mine.onGuildAccessLost,
  };
}
