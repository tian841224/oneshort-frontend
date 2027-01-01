import { useQuery } from '@tanstack/react-query';
import { confirmedMe, memberAccount, useMe, useOwnCharacters } from '../features/identity';
import type { PanelProps } from '../shared/ui/app-shell';
import { Button } from '../shared/ui/button';

/**
 * 大廳顯示後才下載聊天等內容，避免首次載入變慢。開著的分頁在網站更新後會找不到舊的檔案，
 * 以查詢下載可以在失敗時說明並重試，不影響大廳。手機登入後就下載，還沒開啟聊天也能收到隊伍的訊息。
 */
export function CommunityPanel(props: PanelProps) {
  // 在這裡讀取身分並傳入。等內容下載後才讀取，會多送一次 /me 請求。
  const identity = useMe();
  const me = confirmedMe(identity);
  const memberConfirmed = !!memberAccount(identity);
  const own = useOwnCharacters();
  const {
    data: Community,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['community'],
    enabled: props.visible || !!me,
    queryFn: async () => (await import('./-community')).Community,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  if (Community)
    return <Community {...props} me={me} own={own} memberConfirmed={memberConfirmed} />;
  if (!isError) {
    return (
      <div aria-busy="true" className="h-full animate-pulse rounded-lg bg-secondary">
        <p className="sr-only">正在載入聊天</p>
      </div>
    );
  }
  return (
    <div className="grid justify-items-start gap-3">
      <p role="alert" className="text-md text-danger">
        無法載入聊天，請重試或重新整理頁面。
      </p>
      <Button variant="secondary" disabled={isFetching} onClick={() => void refetch()}>
        重試
      </Button>
    </div>
  );
}
