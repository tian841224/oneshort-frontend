import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsDesktop } from '../../../shared/ui/use-desktop';
import type { OwnCharacter, useMe } from '../../identity';
import { chatCopy as copy } from '../copy';
import { useUnread } from '../hooks/use-unread';
import { type Channel, guildChannel, LOBBY, messagingKeys, partyChannel } from '../queries';
import { ChatList } from './chat-list';
import { Conversation } from './conversation';
import { Count } from './count';

function selectionId({ room, guild }: Channel) {
  return guild ? room + ':' + guild.joinedAt : room;
}

/**
 * 隊伍與公會聊天在有資格期間一直掛載，不論在哪一頁都會收到訊息並計算未讀數。
 * 大廳聊天在登入後同樣一直掛載，才知道有沒有人 tag。未登入時第一次看得見才讀取，之後保持掛載。
 */
export function ChatPanel({
  me,
  own,
  account,
  parties,
  openedParty,
  guilds = [],
  guildsConfirmed = false,
  guildsChecking = false,
  onGuildAccessLost,
  visible,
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
  guilds?: { id: string; title: string; joinedAt: string }[];
  guildsConfirmed?: boolean;
  guildsChecking?: boolean;
  onGuildAccessLost?: (guildId: string) => void;
  /** 聊天目前看得見。 */
  visible: boolean;
  /** 手機的「聊天」分頁，顯示 tag 或未讀總數的位置。 */
  tab: HTMLElement | null;
}) {
  const isDesktop = useIsDesktop();
  /** 離會又加入時視為新對話，回到大廳。 */
  const [selected, setSelected] = useState<string>();
  const [entered, setEntered] = useState<string>();
  const [owner, setOwner] = useState(account);
  const [lobbyNeeded, setLobbyNeeded] = useState(false);
  const teams = parties.map(({ id, title }) => ({
    title,
    channel: partyChannel({ id, account: account ?? '', confirmed: !!me }),
  }));
  const member = me?.account.kind === 'MEMBER' && me.account.id === account;
  const confirmed = member && guildsConfirmed;
  const groups =
    account && (member || me === undefined)
      ? guilds.map(({ id, title, joinedAt }) => ({
          title,
          channel: guildChannel({
            id,
            account,
            joinedAt,
            confirmed,
            canSend: confirmed && !guildsChecking,
          }),
        }))
      : [];
  const rooms = [...teams, ...groups];
  const joined = teams.find(({ channel }) => channel.party?.id === openedParty)?.channel.room;
  if (account !== owner) {
    setOwner(account);
    setSelected(undefined);
  }
  if (selected && !rooms.some(({ channel }) => selectionId(channel) === selected))
    setSelected(undefined);
  // 進入已入隊的房間頁，或在房間頁入隊時切到該隊的聊天。
  if (joined !== entered) {
    setEntered(joined);
    if (joined) setSelected(joined);
  }
  const available = me ? rooms.filter(({ channel }) => channel.guild?.confirmed !== false) : [];
  const current = available.find(({ channel }) => selectionId(channel) === selected)?.channel;
  if ((me || (visible && !current)) && !lobbyNeeded) setLobbyNeeded(true);
  // 確認身分期間只是暫時露出大廳聊天，不算看過。
  const reading = selected ? current : LOBBY;
  const counts = useUnread(
    [...rooms.map(({ channel }) => channel), ...(lobbyNeeded ? [LOBBY] : [])],
    own,
    visible ? reading : undefined,
  );
  // 大廳的訊息很多，只計算 tag 自己的。確認身分前只列出大廳聊天，不顯示上一個帳號的內容。
  const entries = [
    {
      id: undefined,
      title: isDesktop || groups.length ? copy.lobbyTitle : copy.lobby,
      unread: 0,
      mentions: me ? (counts[rooms.length]?.mentions ?? 0) : 0,
    },
    ...available.map(({ channel, title }, index) => ({
      id: selectionId(channel),
      title,
      unread: 0,
      mentions: 0,
      ...counts[index],
    })),
  ];
  const total = (of: 'unread' | 'mentions') => entries.reduce((sum, entry) => sum + entry[of], 0);
  const badge = total('mentions') > 0 ? 'mentions' : 'unread';
  // 桌機固定顯示，位置不隨有沒有加入隊伍改變。手機有其他聊天室可切換時才顯示。
  const list = (isDesktop || entries.length > 1) && (
    <ChatList entries={entries} selected={current && selected} onSelect={setSelected} />
  );
  return (
    <div className="flex h-full min-h-0 flex-col">
      {list}
      {me &&
        tab &&
        createPortal(
          <Count
            tone={badge === 'mentions' ? 'mention' : 'primary'}
            count={total(badge)}
            label={copy[badge](total(badge))}
            className="h-4.5 min-w-4.5 text-[11px]"
          />,
          tab,
        )}
      {lobbyNeeded && (
        <Conversation
          channel={LOBBY}
          title={copy.lobbyTitle}
          hidden={current !== undefined}
          me={me}
          own={own}
        />
      )}
      {rooms.map(({ title, channel }) => (
        <Conversation
          key={messagingKeys.chat(channel).join()}
          channel={channel}
          title={title}
          hidden={current?.room !== channel.room}
          onGuildAccessLost={onGuildAccessLost}
          me={me}
          own={own}
        />
      ))}
    </div>
  );
}
