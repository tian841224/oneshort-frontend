import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import './dialog.css';

interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  mode: 'drawer' | 'sheet' | 'compact';
  busy?: boolean;
  title: string;
  subtitle?: string | undefined;
  children: ReactNode;
  footer?: ReactNode;
}

function DrawerHandle({ onClose }: { onClose: () => void }) {
  const start = useRef<{ pointerId: number; y: number } | null>(null);
  return (
    <div
      aria-hidden="true"
      className="dialog-handle"
      data-testid="drawer-handle"
      onPointerDown={(event) => {
        if (event.button !== 0 || start.current) return;
        start.current = { pointerId: event.pointerId, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={(event) => {
        if (start.current?.pointerId !== event.pointerId) return;
        const distance = event.clientY - start.current.y;
        start.current = null;
        if (distance >= 64) onClose();
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
    />
  );
}

export function ResponsiveDialog({
  open,
  onClose,
  mode,
  busy = false,
  title,
  subtitle,
  children,
  footer,
}: ResponsiveDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const backdropClick = useRef(false);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    const trigger = document.activeElement;
    element.showModal();
    document.documentElement.classList.add('modal-open');
    return () => {
      element.close();
      // 可能疊在其他視窗上，還有視窗開著時背景仍不能捲動。
      if (!document.querySelector('dialog[open]'))
        document.documentElement.classList.remove('modal-open');
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [open, title, subtitle]);

  if (!open) return null;

  return (
    <dialog
      ref={dialog}
      className="dialog"
      data-mode={mode}
      aria-labelledby={titleId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onPointerDown={(event) => {
        backdropClick.current = event.target === event.currentTarget;
      }}
      onPointerUp={(event) => {
        if (event.target !== event.currentTarget) backdropClick.current = false;
      }}
      onClick={(event) => {
        if (!busy && backdropClick.current && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel">
        {mode === 'drawer' && <DrawerHandle onClose={onClose} />}
        <div className="dialog-header">
          <h2 id={titleId} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          {subtitle && <span aria-live="polite">{subtitle}</span>}
          <button type="button" aria-label="關閉" disabled={busy} onClick={onClose}>
            <X aria-hidden="true" size={24} strokeWidth={1.8} />
          </button>
        </div>
        <div className="dialog-content" ref={content}>
          {children}
        </div>
        {footer && <div className="dialog-footer">{footer}</div>}
      </div>
    </dialog>
  );
}
