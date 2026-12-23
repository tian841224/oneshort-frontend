import { Check } from 'lucide-react';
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
        className="w-14.5 enabled:text-action"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        設定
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

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const online = useOnline();
  const [selected, select] = useState<Theme>(
    () => themes.find(({ id }) => id === document.documentElement.dataset.theme)?.id ?? 'default',
  );
  const saved = useRef(selected);

  useLayoutEffect(() => {
    return () => {
      document.documentElement.dataset.theme = saved.current;
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = selected;
  }, [selected]);

  function save() {
    if (!online) return;
    try {
      localStorage.setItem('oneshort.theme', selected);
      saved.current = selected;
    } catch {
      saved.current = 'default';
    }
    onClose();
  }

  return (
    <ResponsiveDialog
      open
      mode="compact"
      title="設定"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="enabled:text-action" onClick={onClose}>
            取消
          </Button>
          <Button disabled={!online} onClick={save}>
            儲存
          </Button>
        </>
      }
    >
      <fieldset aria-label="主題" className="grid gap-2">
        {themes.map(({ id, name }) => (
          <label
            key={id}
            data-checked={id === selected}
            className="theme-choice relative flex min-h-14 items-center justify-between rounded-lg border px-4 text-lg font-bold"
          >
            <input
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              type="radio"
              name="theme"
              value={id}
              checked={id === selected}
              onChange={() => {
                select(id);
              }}
            />
            {name}
            <span aria-hidden="true" data-palette={id} />
            {id === selected && <Check aria-hidden="true" size={20} className="absolute right-4" />}
          </label>
        ))}
      </fieldset>
    </ResponsiveDialog>
  );
}
