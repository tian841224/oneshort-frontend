import { ChevronDown, Search } from 'lucide-react';
import { type KeyboardEvent, type Ref, useEffect, useId, useRef, useState } from 'react';
import type { components } from '../../../contract/openapi.gen';
import { control, hint } from '../../../shared/ui/field';
import { filterCopy } from '../copy';
import { formCopy as copy } from '../page-copy';

type GameMap = components['schemas']['CatalogMapItem'];

/** 主檔的地圖名稱混用全形與半形，比對時視為相同。 */
function normalize(text: string) {
  return text.normalize('NFKC').trim().toLowerCase();
}

/** 從地圖主檔選一張，可以輸入文字搜尋。展開的清單與最近的定位容器同寬，由外層決定寬度。 */
export function MapPicker({
  id,
  ref,
  maps,
  loading,
  value,
  valueName,
  error,
  disabled,
  onChange,
}: {
  id: string;
  ref: Ref<HTMLButtonElement>;
  maps: GameMap[] | undefined;
  loading: boolean;
  value: number | null;
  /** 主檔還沒讀到，或已經沒有這張地圖時顯示的名稱。 */
  valueName: string | undefined;
  error: string | undefined;
  disabled: boolean;
  onChange: (id: number) => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const chosen = maps?.find((map) => map.id === value);
  const name = chosen?.name ?? valueName;
  const text = name ?? (loading ? copy.loading : copy.chooseMap);

  function close() {
    setOpen(false);
    field.current?.querySelector('button')?.focus();
  }

  return (
    <div
      ref={field}
      onBlur={({ relatedTarget }) => {
        if (!field.current?.contains(relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={ref}
        type="button"
        className={control + ' flex items-center gap-2 text-left aria-expanded:border-accent'}
        aria-label={`${filterCopy.target}：${text}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-busy={loading}
        disabled={disabled || !maps}
        {...hint(id, error)}
        onMouseDown={(event) => {
          // Safari 的按鈕不會取得焦點，清單會先因失去焦點收起，再被這次點選打開。
          if (open) event.preventDefault();
        }}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
      >
        <span className={'min-w-0 flex-1 truncate ' + (name ? '' : 'text-muted')}>{text}</span>
        <ChevronDown className="shrink-0 text-muted" aria-hidden="true" size={16} />
      </button>
      {open && maps && (
        <MapList
          maps={maps}
          value={value}
          onChoose={(map) => {
            onChange(map.id);
            close();
          }}
          onClose={close}
        />
      )}
    </div>
  );
}

function MapList({
  maps,
  value,
  onChoose,
  onClose,
}: {
  maps: GameMap[];
  value: number | null;
  onChoose: (map: GameMap) => void;
  onClose: () => void;
}) {
  const id = useId();
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      maps.findIndex((map) => map.id === value),
    ),
  );
  const matched = maps.filter(({ name }) => normalize(name).includes(normalize(query)));
  const activeId = matched[active] && id + String(matched[active].id);

  useEffect(() => {
    search.current?.focus();
  }, []);
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function handleKey(event: KeyboardEvent) {
    // 注音等輸入法以同樣的按鍵選字。Safari 先結束組字才送出按鍵，此時只有 keyCode 229 能分辨。
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- 沒有其他屬性能分辨。
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown') setActive(Math.min(active + 1, matched.length - 1));
    else if (event.key === 'ArrowUp') setActive(Math.max(active - 1, 0));
    else if (event.key === 'Escape') onClose();
    else if (event.key === 'Enter') {
      if (matched[active]) onChoose(matched[active]);
    } else return;
    // Enter 不送出表單，Esc 不關閉視窗。
    event.preventDefault();
  }

  return (
    <div className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-row border border-divider bg-topbar shadow-xl">
      <div className="relative border-b border-divider p-2">
        <Search
          className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
          size={17}
        />
        <input
          ref={search}
          type="text"
          role="combobox"
          aria-label={copy.searchMap}
          aria-autocomplete="list"
          aria-expanded={matched.length > 0}
          aria-controls={matched.length > 0 ? id : undefined}
          aria-activedescendant={activeId}
          placeholder={copy.searchMap}
          autoComplete="off"
          className={control + ' indent-6.5'}
          value={query}
          onChange={({ target }) => {
            setQuery(target.value);
            setActive(0);
          }}
          onKeyDown={handleKey}
        />
      </div>
      {matched.length > 0 ? (
        <ul
          id={id}
          role="listbox"
          aria-label={filterCopy.target}
          className="max-h-55 overflow-y-auto overscroll-contain"
          // 按住清單時不讓搜尋框失去焦點，否則清單會先收起。
          onMouseDown={(event) => {
            event.preventDefault();
          }}
        >
          {matched.map((map, index) => (
            <li
              key={map.id}
              id={id + String(map.id)}
              role="option"
              aria-selected={map.id === value}
              className={
                'flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-md text-title hover:bg-selected ' +
                (index === active ? 'bg-selected' : '')
              }
              onClick={() => {
                onChoose(map);
              }}
            >
              {map.name}
              <span className="shrink-0 text-xs text-muted">{map.region}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="px-3 py-3 text-md text-muted">
          {copy.noMap}
        </p>
      )}
    </div>
  );
}
