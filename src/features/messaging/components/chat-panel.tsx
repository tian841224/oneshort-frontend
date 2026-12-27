import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import type { OwnCharacter, useMe } from '../../identity';
import { chatCopy as copy } from '../copy';
import { useUnread } from '../hooks/use-unread';
import { LOBBY, messagingKeys, partyChannel } from '../queries';
import { ChatList, Unread } from './chat-list';
import { Conversation } from './conversation';

/**
 * 大廳聊天與各隊伍聊天。隊伍聊天在隊期間一直掛載，不論在哪一頁都會收到訊息並計算未讀數。
 * 大廳聊天第一次看得見時才讀取，之後保持掛載。
 */
export function ChatPanel({
  me,
  own,
  account,
  parties,
  openedParty,
  visible,
  nav,
  tab,
}: {
  me: ReturnType<typeof useMe>['data'];
  own: OwnCharacter[] | undefined;
  /** 隊伍聊天屬於哪個帳號。重新確認身分期間 me 為 undefined，這裡仍是上一個帳號。 */
  account: string | undefined;
  /** 帳號在隊的房間。 */
  parties: { id: string; title: string }[];
  /** 目前開啟的房間頁，不一定已經入隊。 */
  openedParty: string | undefined;
  /** 聊天目前看得見。 */
  visible: boolean;
  /** 左側選單下方，桌機不在房間頁時顯示清單的位置。 */
  nav: HTMLElement | null;
  /** 手機的「聊天」分頁，顯示未讀總數的位置。 */
  tab: HTMLElement | null;
}) {
  const isDesktop = useIsDesktop();
  /** 目前的隊伍聊天，沒有時為大廳聊天。 */
  const [selected, setSelected] = useState<string>();
  const [entered, setEntered] = useState<string>();
  const [lobbyNeeded, setLobbyNeeded] = useState(false);
  const joined = parties.find(({ id }) => id === openedParty)?.id;
  // 離隊後回到大廳聊天，之後重新加入也不自動切換。
  if (selected && !parties.some(({ id }) => id === selected)) setSelected(undefined);
  // 進入已入隊的房間頁，或在房間頁入隊時切到該隊的聊天。
  if (joined !== entered) {
    setEntered(joined);
    if (joined) setSelected(joined);
  }
  // 確認身分前先隱藏隊伍聊天，不卸載，仍是同一個帳號時才能恢復草稿與還沒有結果的訊息。
  const current = me ? selected : undefined;
  if (visible && !current && !lobbyNeeded) setLobbyNeeded(true);

  const rooms = parties.map((party) => ({
    ...party,
    channel: partyChannel({ id: party.id, account: account ?? '', confirmed: !!me }),
  }));
  const unread = useUnread(
    rooms.map(({ channel }) => channel),
    own,
    visible ? rooms.find(({ id }) => id === current)?.channel : undefined,
  );
  const inNav = isDesktop && !openedParty;
  const list = me && rooms.length > 0 && (
    <ChatList
      entries={[
        { id: undefined, title: isDesktop ? copy.lobbyTitle : copy.lobby, unread: 0 },
        ...rooms.map(({ id, title }, index) => ({ id, title, unread: unread[index] ?? 0 })),
      ]}
      selected={current}
      inNav={inNav}
      onSelect={setSelected}
    />
  );
  // 手機的切換列已經標示目前的聊天室。
  const titleClass = list && !inNav ? 'max-lg:sr-only lg:mt-4.5' : '';
  return (
    <div className="flex h-full min-h-0 flex-col">
      {inNav ? nav && createPortal(list, nav) : list}
      {me &&
        tab &&
        createPortal(
          <Unread
            count={unread.reduce((sum, count) => sum + count, 0)}
            className="h-4.5 min-w-4.5 text-[11px]"
          />,
          tab,
        )}
      {lobbyNeeded && (
        <Conversation
          channel={LOBBY}
          title={copy.lobbyTitle}
          titleClass={titleClass}
          hidden={current !== undefined}
          me={me}
          own={own}
        />
      )}
      {rooms.map(({ id, title, channel }) => (
        <Conversation
          key={messagingKeys.chat(channel).join()}
          channel={channel}
          title={title}
          titleClass={titleClass}
          hidden={current !== id}
          me={me}
          own={own}
        />
      ))}
    </div>
  );
}
