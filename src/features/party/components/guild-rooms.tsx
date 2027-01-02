import type { ReactNode } from 'react';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { FlashNotice } from '../../../shared/ui/flash-notice';
import { useCreateRoom } from '../hooks/use-create-room';
import { useEnterParty } from '../hooks/use-enter-party';
import { usePartyEntry } from '../hooks/use-party-entry';
import { guildPartyCopy as copy } from '../page-copy';
import type { Room } from '../room';
import { CreateButton, CreateDialog } from './create-entry';
import type { GuildTarget } from './create-room';
import { EntryDialogs } from './entry-dialogs';
import { RoomCard } from './room-card';

/**
 * 在公會頁建立與進入公會隊伍，流程和大廳相同。清單由公會模組讀取與排列，
 * children 取得建立按鈕，以及把一間房畫成卡片的函式。
 */
export function GuildRooms({
  guild,
  suspended,
  disabled,
  children,
}: {
  guild: GuildTarget;
  /** 重新確認身分或會籍，暫時收起內容。 */
  suspended: boolean;
  disabled: boolean;
  children: (create: ReactNode, card: (room: Room) => ReactNode) => ReactNode;
}) {
  const enter = useEnterParty();
  const entry = usePartyEntry(enter);
  const creation = useCreateRoom();
  return (
    <div className="relative" hidden={suspended}>
      <FlashNotice
        className="inset-x-0 -top-1.5 mx-auto w-72.5 max-w-full text-md"
        text={entry.failure?.text}
        onEnd={entry.clear}
      />
      {children(
        <div className="flex items-center gap-3">
          {entry.seconds > 0 && (
            <p className="text-sm text-muted">{commonCopy.retryIn(entry.seconds)}</p>
          )}
          <CreateButton entry={entry} creation={creation} label={copy.create} disabled={disabled} />
        </div>,
        (room) => (
          <RoomCard
            room={room}
            disabled={disabled || entry.active || entry.seconds > 0}
            onClick={() => {
              entry.enter(room.id);
            }}
          />
        ),
      )}
      <EntryDialogs entry={entry} />
      <CreateDialog
        creation={creation}
        guild={guild}
        hidden={suspended}
        disabled={disabled}
        onCreated={enter}
      />
    </div>
  );
}
