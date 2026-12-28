import { NotificationCenter } from '../features/messaging';
import { useCheckParty, useEnterParty } from '../features/party';
import type { NotificationsProps } from '../shared/ui/app-shell';

/** 通知中心，點選隊伍的通知時前往房間。 */
export function Notifications({ showMain, ...slots }: NotificationsProps) {
  const checkParty = useCheckParty();
  const enterParty = useEnterParty();
  return (
    <NotificationCenter
      {...slots}
      checkParty={checkParty}
      onEnterParty={(partyId) => {
        enterParty(partyId);
        showMain();
      }}
    />
  );
}
