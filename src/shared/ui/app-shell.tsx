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

const ROOMS = '房間';
const PARTIES = '隊伍';
const NOTICES = '通知';
const CHAT = '聊天';
const sections = [
  { label: ROOMS, icon: LayoutGrid },
  { label: PARTIES, icon: Users },
  { label: '公會', icon: Castle },
  { label: NOTICES, icon: Bell },
  { label: CHAT, icon: MessagesSquare },
];
const OPEN_SECTIONS = [ROOMS, PARTIES, NOTICES, CHAT];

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

export interface NotificationsProps {
  /** 手機「通知」分頁的圖示右上角。 */
  tab: HTMLElement | null;
  /** 手機選取「通知」時的內容區，其他時候為 null。 */
  pane: HTMLElement | null;
  /** 手機回到主畫面。 */
  showMain: () => void;
}

export function AppShell({
  children,
  panel,
  notifications,
  account,
  status,
  inParties,
  onRooms,
  onParties,
}: {
  children: ReactNode;
  /** 右側欄原本的內容，手機在「聊天」顯示。一直保持掛載，切換頁面或旋轉螢幕時狀態不會遺失。 */
  panel: (props: PanelProps) => ReactNode;
  /** 頂列在帳號左側的內容，手機改在「通知」分頁顯示。 */
  notifications?: (props: NotificationsProps) => ReactNode;
  account?: ReactNode;
  status?: ReactNode;
  /** 主畫面屬於「隊伍」，否則屬於「房間」。 */
  inParties?: boolean;
  /** 前往「房間」。手機從通知或聊天返回原本的主畫面時不呼叫。 */
  onRooms?: () => void;
  /** 前往「隊伍」，同上。 */
  onParties?: () => void;
}) {
  /** 手機蓋住主畫面的分頁。桌機固定顯示主畫面與聊天，不使用。 */
  const [selected, setSelected] = useState<string>();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [cover, setCover] = useState<PanelCover | null>(null);
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const [chatTab, setChatTab] = useState<HTMLElement | null>(null);
  const [noticeTab, setNoticeTab] = useState<HTMLElement | null>(null);
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const isDesktop = useIsDesktop();
  const main = inParties ? PARTIES : ROOMS;
  const current = (isDesktop ? undefined : selected) ?? main;
  const showChat = current === CHAT;
  const covered = cover !== null && current === main;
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
    <div
      className="app-shell"
      data-panel={
        current === NOTICES
          ? 'notifications'
          : showChat
            ? 'chat'
            : mainCovered
              ? 'cover'
              : undefined
      }
    >
      <TopBar status={status}>
        <div className="flex min-w-0 items-center gap-3.5 pl-2">
          {notifications?.({
            tab: noticeTab,
            pane,
            showMain: () => {
              setSelected(undefined);
            },
          })}
          {account}
        </div>
      </TopBar>
      <Connectivity />
      <div className="workspace">
        <nav aria-label="主要導覽">
          {sections.map(({ label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              disabled={!OPEN_SECTIONS.includes(label)}
              aria-current={label === current ? 'page' : undefined}
              onClick={() => {
                if (label === NOTICES || label === CHAT) {
                  setSelected(label);
                  return;
                }
                setSelected(undefined);
                if (label === main && cover && !isDesktop) cover.close();
                else if (label !== main || current === main)
                  (label === PARTIES ? onParties : onRooms)?.();
              }}
            >
              <span className="relative">
                <Icon size={20} aria-hidden="true" />
                {label === CHAT && <span ref={setChatTab} className="absolute -top-2 left-3" />}
                {label === NOTICES && (
                  <span ref={setNoticeTab} className="absolute -top-2 left-3" />
                )}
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
            {panel({ visible: isDesktop ? !covered : showChat, nav, tab: chatTab })}
          </div>
          <div ref={setSlot} hidden={!covered} className="grid min-h-full grid-cols-1" />
        </aside>
        {current === NOTICES && <div ref={setPane} className="notification-pane" />}
      </div>
    </div>
  );
}
