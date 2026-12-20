import { Check, ChevronRight, Settings } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from './button';
import { useOnline } from './connectivity';
import { ResponsiveDialog } from './dialog';
import './theme-settings.css';

const themes = [
  { id: 'default', name: '預設' },
  { id: 'night', name: '星夜藍紫' },
  { id: 'henesys', name: '弓箭手村' },
  { id: 'ellinia', name: '魔法森林' },
  { id: 'orbis', name: '天空之城' },
] as const;

type Theme = (typeof themes)[number]['id'];

export function ThemeSettings() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        className="theme-trigger size-11"
        aria-label="設定"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        <Settings size={20} />
      </Button>
      {open && (
        <SettingsDialog
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const online = useOnline();
  const [preview, setPreview] = useState<Theme | null>(null);
  const saved = useRef<Theme>('default');

  useLayoutEffect(() => {
    const root = document.documentElement;
    saved.current = themes.find(({ id }) => id === root.dataset.theme)?.id ?? 'default';
    return () => {
      root.dataset.theme = saved.current;
    };
  }, []);

  useLayoutEffect(() => {
    if (preview) document.documentElement.setAttribute('data-theme', preview);
  }, [preview]);

  function save() {
    if (!preview || !online) return;
    try {
      localStorage.setItem('oneshort.theme', preview);
      saved.current = preview;
    } catch {
      saved.current = 'default';
    }
    onClose();
  }

  return (
    <ResponsiveDialog
      open
      mode="settings"
      title={preview ? '主題' : '設定'}
      subtitle={preview ? '偏好' : ''}
      onClose={onClose}
      footer={
        preview && (
          <>
            <Button variant="secondary" className="lg:font-normal" onClick={onClose}>
              取消
            </Button>
            <Button className="lg:font-normal" disabled={!online} onClick={save}>
              儲存
            </Button>
          </>
        )
      }
    >
      {preview ? (
        <fieldset aria-label="主題" className="grid gap-3.5">
          {themes.map(({ id, name }) => (
            <label
              key={id}
              data-checked={id === preview}
              className="theme-choice relative flex min-h-16.5 items-center rounded-lg border py-2 pr-5 pl-4 text-lg font-bold lg:font-normal"
            >
              <input
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                type="radio"
                name="theme"
                value={id}
                checked={id === preview}
                onChange={() => {
                  setPreview(id);
                }}
              />
              {name}
              <span aria-hidden="true" data-palette={id} />
              {id === preview ? <Check size={18} /> : <ChevronRight size={18} />}
            </label>
          ))}
        </fieldset>
      ) : (
        <>
          <h3 className="mb-3 text-sm font-bold text-accent">偏好</h3>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setPreview(saved.current);
            }}
          >
            主題
            <ChevronRight size={18} />
          </Button>
        </>
      )}
    </ResponsiveDialog>
  );
}
