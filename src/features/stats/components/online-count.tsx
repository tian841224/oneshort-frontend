import { statsCopy } from '../copy';
import { useOnlineCountEvents } from '../events';
import { useOnlineCount } from '../queries';

export function OnlineCount() {
  useOnlineCountEvents();
  const { data: count, isError } = useOnlineCount();
  // 後端暫時算不出人數時回 0，和讀取失敗一樣不顯示。
  if (isError || !count) return null;
  return (
    <p className="hidden items-center gap-1.5 text-xs leading-[1.2] font-bold whitespace-nowrap text-recruiting before:size-2 before:rounded-full before:bg-current min-[360px]:flex lg:text-md lg:leading-[1.2] lg:font-normal">
      {count.toLocaleString('zh-TW')} <span>{statsCopy.online}</span>
    </p>
  );
}
