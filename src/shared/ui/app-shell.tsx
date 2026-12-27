import { useQueryClient } from '@tanstack/react-query';
import { Bell, Castle, LayoutGrid, MessagesSquare, Users, WifiOff } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useRealtimePaused } from '../realtime';
import { useOnline } from './connectivity';
import logo from './oneshort.png';
import { useIsDesktop } from './use-desktop';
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

const sections = [
  { label: '房間', icon: LayoutGrid },
  { label: '隊伍', icon: Users },
  { label: '公會', icon: Castle },
  { label: '通知', icon: Bell },
  { label: '聊天', icon: MessagesSquare },
];

interface PanelCover {
  close: () => void;
}

const PanelContext = createContext<{
  slot: HTMLElement | null;
  setCover: (cover: PanelCover | null) => void;
} | null>(null);

/**
 * 把內容放到右側欄，卸載後恢復原本的內容。手機沒有右側欄，改為蓋住主畫面。
 * 原本的內容保持掛載，輸入中的文字不會遺失。手機的主畫面也保留捲動位置。
 */
export function SidePanel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panel = useContext(PanelContext);
  const setCover = panel?.setCover;
  const close = useEffectEvent(onClose);
  useLayoutEffect(() => {
    setCover?.({
      close: () => {
        close();
      },
    });
    return () => {
      setCover?.(null);
    };
  }, [setCover]);
  return panel?.slot && createPortal(children, panel.slot);
}

export interface PanelProps {
  /** 右側欄目前看得見。 */
  visible: boolean;
  /** 桌機左側選單的下方。 */
  nav: HTMLElement | null;
  /** 手機「聊天」分頁的圖示右上角。 */
  tab: HTMLElement | null;
}

export function AppShell({
  children,
  panel,
  account,
  status,
  onHome,
}: {
  children: ReactNode;
  /** 右側欄原本的內容，手機在「聊天」顯示。一直保持掛載，切換頁面或旋轉螢幕時狀態不會遺失。 */
  panel: (props: PanelProps) => ReactNode;
  account?: ReactNode;
  status?: ReactNode;
  /** 主畫面已經顯示時再按「房間」。 */
  onHome?: () => void;
}) {
  const [chatSelected, setChatSelected] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [cover, setCover] = useState<PanelCover | null>(null);
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState<HTMLElement | null>(null);
  const isDesktop = useIsDesktop();
  const showChat = !isDesktop && chatSelected;
  const covered = cover !== null && !showChat;
  const mainCovered = covered && !isDesktop;
  const panelContext = useMemo(() => ({ slot, setCover }), [slot]);

  useLayoutEffect(() => {
    if (!mainCovered) return;
    const trigger = document.activeElement;
    slot?.querySelector('h2')?.focus({ preventScroll: true });
    return () => {
      // 改按其他分頁時，焦點留在使用者按下的按鈕。
      if (trigger instanceof HTMLElement && document.activeElement === document.body) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [mainCovered, slot]);

  return (
    <div className="app-shell" data-panel={showChat ? 'chat' : mainCovered ? 'cover' : undefined}>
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
                if (label !== '房間') return;
                if (cover && !isDesktop) cover.close();
                else if (!showChat) onHome?.();
              }}
            >
              <span className="relative">
                <Icon size={20} aria-hidden="true" />
                {label === '聊天' && <span ref={setTab} className="absolute -top-2 left-3" />}
              </span>
              {label}
            </button>
          ))}
          <div ref={setNav} />
        </nav>
        <PanelContext value={panelContext}>
          <main tabIndex={0} inert={mainCovered} data-scroll-restoration-id="main">
            {children}
          </main>
        </PanelContext>
        <aside aria-label="社群" tabIndex={0}>
          <div hidden={covered} className="h-full">
            {panel({ visible: isDesktop ? !covered : showChat, nav, tab })}
          </div>
          <div ref={setSlot} hidden={!covered} className="grid min-h-full grid-cols-1" />
        </aside>
      </div>
    </div>
  );
}
