import { type LucideIcon, Puzzle, Skull, Swords, Users } from 'lucide-react';
import type { Room } from '../room';

const icons: Partial<Record<string, LucideIcon>> = { BOSS: Skull, GROUP: Puzzle, TRAINING: Swords };

export function RoomThumbnail({ type, className }: { type: Room['type']; className: string }) {
  const Icon = icons[type] ?? Users;
  return (
    <span
      aria-hidden="true"
      className={'grid place-items-center rounded-row bg-badge text-badge-text ' + className}
    >
      <Icon size={32} strokeWidth={1.6} />
    </span>
  );
}
