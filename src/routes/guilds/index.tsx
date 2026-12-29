import { createFileRoute, useLocation, useRouter } from '@tanstack/react-router';
import { GuildDirectory } from '../../features/guild';

export const Route = createFileRoute('/guilds/')({ component: Directory });

function Directory() {
  const navigate = Route.useNavigate();
  const { history } = useRouter();
  const gone = useLocation({ select: ({ state }) => state.guildGone === true });
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <GuildDirectory
        gone={gone}
        onNoticeRead={() => {
          history.replace(history.location.href);
        }}
        onOpen={(guildId) => void navigate({ to: '/guilds/$guildId', params: { guildId } })}
      />
    </>
  );
}
