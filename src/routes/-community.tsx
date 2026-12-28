import { useParams } from '@tanstack/react-router';
import { type ComponentProps, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChatPanel } from '../features/messaging';
import { useJoinedParties } from '../features/party';
import { OnlineMembers } from '../features/stats';
import type { PanelProps } from '../shared/ui/app-shell';
import { useIsDesktop } from '../shared/ui/use-desktop';

type Props = Omit<ComponentProps<typeof ChatPanel>, 'account' | 'parties' | 'openedParty'> &
  Pick<PanelProps, 'nav'>;

/** 桌機右側欄與手機「聊天」的內容，另外包含左側選單下方的線上成員。 */
export function Community({ nav, ...props }: Props) {
  const { me, own } = props;
  const isDesktop = useIsDesktop();
  // 重新確認身分期間不知道是誰，先沿用上一個帳號。確認換人或登出後，才移除它的隊伍聊天。
  const [account, setAccount] = useState(me?.account.id);
  if (me !== undefined && me?.account.id !== account) setAccount(me?.account.id);
  const parties = useJoinedParties(account, me !== undefined);
  const openedParty = useParams({ strict: false, select: ({ partyId }) => partyId });
  return (
    <>
      {isDesktop && nav && createPortal(<OnlineMembers own={own} />, nav)}
      <ChatPanel {...props} account={account} parties={parties} openedParty={openedParty} />
    </>
  );
}
