import { useParams } from '@tanstack/react-router';
import { type ComponentProps, useState } from 'react';
import { ChatPanel } from '../features/messaging';
import { useJoinedParties } from '../features/party';

type Props = Omit<ComponentProps<typeof ChatPanel>, 'account' | 'parties' | 'openedParty'>;

/** 桌機右側欄與手機「聊天」的內容。 */
export function Community(props: Props) {
  const { me } = props;
  // 重新確認身分期間不知道是誰，先沿用上一個帳號。確認換人或登出後，才移除它的隊伍聊天。
  const [account, setAccount] = useState(me?.account.id);
  if (me !== undefined && me?.account.id !== account) setAccount(me?.account.id);
  const parties = useJoinedParties(account, me !== undefined);
  const openedParty = useParams({ strict: false, select: ({ partyId }) => partyId });
  return <ChatPanel {...props} account={account} parties={parties} openedParty={openedParty} />;
}
