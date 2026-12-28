import { useId } from 'react';
import { Initial } from '../../../shared/ui/initial';
import { catalogName, useJobClasses } from '../../catalog';
import type { OwnCharacter } from '../../identity';
import { entryCopy, roomCopy } from '../copy';

export type Choice = Pick<OwnCharacter, 'id' | 'name' | 'level' | 'job_class_id'>;

/** seat 是角色所在的席位，有提供才顯示。detail 取代等級與職業。other 表示其他玩家的角色。 */
export function CharacterInfo({
  name,
  level,
  job_class_id,
  seat,
  detail,
  other = false,
}: Choice & { seat?: string | undefined; detail?: string | undefined; other?: boolean }) {
  const { data: jobs } = useJobClasses();
  return (
    <>
      <Initial name={name} size="menu" other={other} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg leading-5.25 font-bold text-title">{name}</span>
        {detail === undefined ? (
          <span className="block text-xs leading-4.25">
            {seat && seat + ' · '}
            {roomCopy.level(level)} {jobs && catalogName(jobs, job_class_id)}
          </span>
        ) : (
          <span className="block truncate text-sm leading-4.5">{detail}</span>
        )}
      </span>
    </>
  );
}

/** 從多個角色選一個。allowAll 時最後加上「全部角色」，選取時值為 undefined。 */
export function CharacterOptions({
  question,
  characters,
  allowAll = false,
  value,
  disabled = false,
  onChange,
}: {
  question: string;
  characters: Choice[];
  allowAll?: boolean;
  value: string | undefined;
  disabled?: boolean;
  onChange: (id: string | undefined) => void;
}) {
  const id = useId();
  const options = allowAll ? [...characters, undefined] : characters;
  return (
    <div role="radiogroup" aria-labelledby={id} className="grid gap-2">
      <p id={id} className="mb-1 text-md leading-5.5">
        {question}
      </p>
      {options.map((character) => (
        <label
          key={character?.id ?? 'ALL'}
          className="flex min-h-14 cursor-pointer items-center gap-3 rounded-row border border-divider px-3 py-2 has-checked:border-accent has-checked:bg-current-role"
        >
          {character ? (
            <CharacterInfo {...character} />
          ) : (
            <span className="flex-1 text-lg font-bold text-title">{entryCopy.everyone}</span>
          )}
          <input
            type="radio"
            name={id}
            checked={character?.id === value}
            disabled={disabled}
            onChange={() => {
              onChange(character?.id);
            }}
            className="size-5 shrink-0 appearance-none rounded-full border-2 border-muted checked:border-6 checked:border-accent"
          />
        </label>
      ))}
    </div>
  );
}
