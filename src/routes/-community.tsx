import type { ComponentProps } from 'react';
import { LobbyChat } from '../features/messaging';

/** 桌機右側欄與手機「聊天」的內容。 */
export function Community({ me, own }: Pick<ComponentProps<typeof LobbyChat>, 'me' | 'own'>) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <LobbyChat me={me} own={own} />
    </div>
  );
}
