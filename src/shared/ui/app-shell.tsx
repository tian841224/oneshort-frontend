import { useQueryClient } from '@tanstack/react-query';
import { Bell, Castle, LayoutGrid, MessagesSquare, Users, WifiOff } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useRealtimePaused } from '../realtime';
import { useOnline } from './connectivity';
import logo from './oneshort.png';
import './app-shell.css';

export function TopBar({ status, children }: { status?: ReactNode; children?: ReactNode }) {
  return (
    <header className="site-header">
      <div className="flex shrink-0 items-center gap-2">
        <img width="34" height="34" src={logo} alt="" />
        <div className="site-name">
          <span className="text-base font-bold text-title min-[360px]:text-xl">OneShort</span>
          {status}
        </div>
      </div>
      {children}
    </header>
  );
}

function Connectivity() {
  const online = useOnline();
  const paused = useRealtimePaused();
  const client = useQueryClient();
  useEffect(() => {
    function refresh() {
      void client.invalidateQueries({}, { cancelRefetch: false });
    }
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('online', refresh);
    };
  }, [client]);
  if (online && !paused) return null;
  return (
    <div role="status" className="offline-banner">
      <WifiOff size={20} aria-hidden="true" />
      {online ? (
        <span>開啟的分頁過多，即時更新已暫停</span>
      ) : (
        <span>
          目前離線，<span className="hidden lg:inline">暫時無法送出。</span>恢復連線後會自動更新。
        </span>
      )}
    </div>
  );
}

function subscribeLayout(listener: () => void) {
  window.addEventListener('resize', listener);
  return () => {
    window.removeEventListener('resize', listener);
  };
}

const sections = [
  { label: '房間', icon: LayoutGrid },
  { label: '隊伍', icon: Users },
  { label: '公會', icon: Castle },
  { label: '通知', icon: Bell },
  { label: '聊天', icon: MessagesSquare },
];

export function AppShell({
  children,
  panel,
  account,
  status,
}: {
  children: ReactNode;
  panel: ReactNode;
  account?: ReactNode;
  status?: ReactNode;
}) {
  const [chatSelected, setChatSelected] = useState(false);
  const isDesktop = useSyncExternalStore(subscribeLayout, () => window.innerWidth >= 1024);
  const showChat = !isDesktop && chatSelected;
  return (
    <div className="app-shell" data-chat={showChat}>
      <TopBar status={status}>
        <div className="flex min-w-0 items-center gap-2.5 pl-2">{account}</div>
      </TopBar>
      <Connectivity />
      <div className="workspace">
        <nav aria-label="主要導覽">
          {sections.map(({ label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              disabled={label !== '房間' && label !== '聊天'}
              aria-current={label === (showChat ? '聊天' : '房間') ? 'page' : undefined}
              onClick={() => {
                setChatSelected(label === '聊天');
              }}
            >
              <Icon size={20} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
        <main tabIndex={0}>{children}</main>
        <aside aria-label="社群" tabIndex={0}>
          {panel}
        </aside>
      </div>
    </div>
  );
}
