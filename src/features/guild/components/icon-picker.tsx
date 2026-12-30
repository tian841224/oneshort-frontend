import { Button } from '../../../shared/ui/button';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { formCopy as copy } from '../form-copy';
import { guildIcons } from '../icons';

export function IconPicker({
  selected,
  disabled,
  onSelect,
  onClose,
}: {
  selected: string | null;
  disabled: boolean;
  onSelect: (version: string | null) => void;
  onClose: () => void;
}) {
  return (
    <ResponsiveDialog
      open
      mode="compact"
      title={copy.picker}
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {copy.back}
        </Button>
      }
    >
      <div className="grid grid-cols-6 gap-1 max-[350px]:-mx-3 max-[350px]:gap-x-0.5 lg:grid-cols-7 lg:gap-0.5">
        {guildIcons.map(({ src, version }, index) => (
          <button
            type="button"
            key={src}
            disabled={disabled}
            aria-label={version === null ? copy.shield : copy.numberedIcon(index)}
            aria-pressed={selected === version}
            className="flex min-h-11 items-center justify-center rounded-md border-2 border-transparent p-0.5 hover:bg-secondary aria-pressed:border-primary aria-pressed:bg-selected"
            onClick={() => {
              onSelect(version);
            }}
          >
            <img referrerPolicy="no-referrer" alt="" src={src} className="aspect-square w-full" />
          </button>
        ))}
      </div>
    </ResponsiveDialog>
  );
}
