import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ResponsiveDialog } from './dialog';

function Example({ mode }: { mode: 'compact' | 'drawer' | 'sheet' }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState(false);
  return (
    <>
      <button
        onClick={() => {
          setOpen(true);
        }}
      >
        開啟
      </button>
      <ResponsiveDialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        mode={mode}
        title="設定條件"
        subtitle={next ? '2／2' : '1／2'}
        footer={
          <button
            onClick={() => {
              setNext(true);
            }}
          >
            下一步
          </button>
        }
      >
        {next ? '已選擇職業' : '選擇職業'}
      </ResponsiveDialog>
    </>
  );
}

function show(mode: 'compact' | 'drawer' | 'sheet') {
  render(
    <StrictMode>
      <Example mode={mode} />
    </StrictMode>,
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  const trigger = screen.getByRole('button', { name: '開啟' });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: '設定條件' });
  expect(dialog.contains(document.activeElement)).toBe(true);
  return { trigger, dialog };
}

describe('彈出層', () => {
  it('開啟時移入焦點，按關閉後回到原按鈕', () => {
    const { trigger } = show('compact');
    fireEvent.click(screen.getByRole('button', { name: '關閉' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('按 Esc 或手機返回鍵觸發原生取消事件時關閉視窗', () => {
    const { trigger, dialog } = show('drawer');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('點選遮罩才關閉，在內容與遮罩間拖曳不關閉', () => {
    const { dialog } = show('compact');
    const content = screen.getByText('選擇職業');
    fireEvent.click(content);
    fireEvent.pointerDown(content);
    fireEvent.pointerUp(dialog);
    fireEvent.click(dialog);
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(content);
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog')).toBe(dialog);
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(dialog);
    fireEvent.click(dialog);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('疊在其他視窗上時，關閉後焦點回到原本的視窗，背景仍不能捲動', () => {
    const locked = () => document.documentElement.classList.contains('modal-open');
    show('compact');
    const under = screen.getByRole('button', { name: '下一步' });
    under.focus();
    const above = render(
      <ResponsiveDialog open mode="compact" title="提醒" onClose={() => undefined}>
        內容
      </ResponsiveDialog>,
    );
    above.unmount();
    expect(document.activeElement).toBe(under);
    expect(locked()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '關閉' }));
    expect(locked()).toBe(false);
  });

  it('切換步驟時沿用同一個視窗，即使主標題不變也將焦點移回標題', () => {
    const { dialog, trigger } = show('sheet');
    expect(screen.getByText('1／2')).toBeTruthy();
    const next = screen.getByRole('button', { name: '下一步' });
    next.focus();
    fireEvent.click(next);
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(screen.getByText('2／2')).toBeTruthy();
    expect(screen.getByText('已選擇職業')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: '設定條件' }));
    fireEvent.click(screen.getByRole('button', { name: '關閉' }));
    expect(document.activeElement).toBe(trigger);
  });

  it('下拉抽屜把手可關閉，短距離拖曳、往上拖或取消手勢則保留', () => {
    const { dialog } = show('drawer');
    const handle = screen.getByTestId('drawer-handle');
    const down = () => fireEvent.pointerDown(handle, { pointerId: 1, clientY: 400 });
    const releaseAt = (clientY: number) => fireEvent.pointerUp(handle, { pointerId: 1, clientY });
    down();
    releaseAt(420);
    down();
    fireEvent.pointerUp(handle, { pointerId: 2, clientY: 540 });
    expect(screen.getByRole('dialog')).toBe(dialog);
    releaseAt(463);
    expect(screen.getByRole('dialog')).toBe(dialog);
    down();
    releaseAt(260);
    down();
    fireEvent.pointerCancel(handle, { pointerId: 1 });
    releaseAt(540);
    expect(screen.getByRole('dialog')).toBe(dialog);
    down();
    releaseAt(464);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
