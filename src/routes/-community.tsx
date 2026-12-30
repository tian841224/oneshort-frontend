import { useLocation, useParams } from '@tanstack/react-router';
import { type ComponentProps, useState } from 'react';
import { createPortal } from 'react-dom';
import { useChatGuilds } from '../features/guild';
import { ChatPanel } from '../features/messaging';
import { useJoinedParties } from '../features/party';
import { OnlineMembers } from '../features/stats';
import type { PanelProps } from '../shared/ui/app-shell';
import { RetryButton } from '../shared/ui/retry-button';
import { useIsDesktop } from '../shared/ui/use-desktop';

type Props = Pick<ComponentProps<typeof ChatPanel>, 'me' | 'own'> &
  PanelProps & {
    memberConfirmed: boolean;
  };

/** 桌機右側欄與手機「聊天」的內容，另外包含左側選單下方的線上成員。 */
export function Community({ nav, memberConfirmed, ...props }: Props) {
  const { me, own } = props;
  const isDesktop = useIsDesktop();
  // 重新確認身分期間不知道是誰，先沿用上一個帳號。確認換人或登出後，才移除它的隊伍聊天。
  const [account, setAccount] = useState(me?.account.id);
  if (me !== undefined && me?.account.id !== account) setAccount(me?.account.id);
  const parties = useJoinedParties(account, me !== undefined);
  const { guildError, ...membership } = useChatGuilds(account, memberConfirmed);
  const directory = useLocation({ select: ({ pathname }) => pathname === '/guilds' });
  const openedParty = useParams({ strict: false, select: ({ partyId }) => partyId });
  return (
    <div className="flex h-full min-h-0 flex-col">
      {isDesktop && nav && createPortal(<OnlineMembers own={own} />, nav)}
      {props.visible && guildError && !(directory && isDesktop) && (
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <p role="alert" className="text-md text-danger">
            無法取得已加入的公會。
          </p>
          <RetryButton query={guildError} onRetry={guildError.refetch} />
        </div>
      )}
      <ChatPanel
        {...props}
        {...membership}
        account={account}
        parties={parties}
        openedParty={openedParty}
      />
    </div>
  );
}
