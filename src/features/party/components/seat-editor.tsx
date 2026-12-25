import { Minus, Plus } from 'lucide-react';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { Initial } from '../../../shared/ui/initial';
import { catalogName, useJobClasses } from '../../catalog';
import type { OwnCharacter } from '../../identity';
import { roomCopy, seatCopy as copy, vacancyCopy } from '../copy';
import { type Condition, MAX_SLOTS } from '../draft';
import { jobText, levelText } from '../vacancy';
import type { Choice } from './character-options';
import { tagStyle } from './tags';

/** 建房第二步的席位。occupant 是放入的分身，沒有時是空位。 */
export interface SeatView extends Condition {
  occupant: OwnCharacter | undefined;
}

export function SeatEditor({
  leader,
  seats,
  canAdd,
  blocked,
  disabled,
  onResize,
  onBatch,
  onCondition,
  onAdd,
  onRemove,
}: {
  leader: Choice;
  /** 第 2 席起的席位。 */
  seats: SeatView[];
  /** 還有可以放入的分身。 */
  canAdd: boolean;
  /** 最後一席有分身，不能縮減。 */
  blocked: boolean;
  disabled: boolean;
  onResize: (size: number) => void;
  onBatch: () => void;
  onCondition: (order: number) => void;
  onAdd: (order: number) => void;
  onRemove: (order: number, character: OwnCharacter) => void;
}) {
  const id = useId();
  const size = seats.length + 1;
  return (
    <fieldset disabled={disabled} className="-my-1 min-w-0">
      <div className="flex items-center justify-between text-md font-bold text-title">
        <span id={id + '-limit'}>{copy.limit}</span>
        <div role="group" aria-labelledby={id + '-limit'} className="flex items-center gap-1">
          <Step
            label={copy.fewer}
            disabled={size === 1}
            onClick={() => {
              onResize(size - 1);
            }}
          >
            <Minus size={18} aria-hidden="true" />
          </Step>
          <output className="w-10 text-center text-prominent">{size}</output>
          <Step
            label={copy.more}
            disabled={size === MAX_SLOTS}
            onClick={() => {
              onResize(size + 1);
            }}
          >
            <Plus size={18} aria-hidden="true" />
          </Step>
        </div>
      </div>
      {blocked && (
        <p role="alert" className="mt-0.5 mb-1.5 text-sm leading-5 text-danger">
          {copy.occupied(size)}
        </p>
      )}
      <div className="flex min-h-11 items-center justify-between text-md font-bold">
        <h3 id={id + '-list'}>{copy.heading}</h3>
        <button
          type="button"
          className="-mr-2 min-h-11 px-2.5 text-accent disabled:text-muted"
          disabled={seats.every(({ occupant }) => occupant)}
          onClick={onBatch}
        >
          {copy.batch}
        </button>
      </div>
      <ul aria-labelledby={id + '-list'} className="grid grid-cols-1 gap-1.5">
        <Row order={1}>
          <Person {...leader} />
          <span className={tagStyle + ' mr-2 bg-notice-box text-notice'}>{copy.host}</span>
        </Row>
        {seats.map(({ occupant, ...condition }, index) => {
          const order = index + 2;
          if (occupant) {
            return (
              <Row key={order} order={order}>
                <Person {...occupant} />
                <Action
                  label={roomCopy.atSlot(copy.remove, order)}
                  look="text-danger"
                  onClick={() => {
                    onRemove(order, occupant);
                  }}
                >
                  {copy.remove}
                </Action>
              </Row>
            );
          }
          return (
            <Row key={order} order={order}>
              <Vacancy {...condition} />
              {canAdd && (
                <Action
                  label={roomCopy.atSlot(copy.addLabel, order)}
                  look="bg-secondary text-title"
                  onClick={() => {
                    onAdd(order);
                  }}
                >
                  ＋ {copy.add}
                </Action>
              )}
              <Action
                label={roomCopy.atSlot(copy.condition, order)}
                look="bg-selected text-accent"
                onClick={() => {
                  onCondition(order);
                }}
              >
                {copy.condition}
              </Action>
            </Row>
          );
        })}
      </ul>
    </fieldset>
  );
}

function Step({ label, ...props }: { label: string } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-11 place-items-center rounded-action bg-secondary disabled:text-inactive"
      {...props}
    />
  );
}

function Row({ order, children }: { order: number; children: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center gap-1.5 rounded-row bg-nav pr-1 pl-2.5 min-[360px]:gap-2.25">
      <span className="w-4.25 shrink-0 text-sm font-bold text-muted">
        {String(order).padStart(2, '0')}
      </span>
      {children}
    </li>
  );
}

function Person({ name, level, job_class_id }: Choice) {
  const { data: jobs } = useJobClasses();
  return (
    <>
      <Initial name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-md leading-4.75 font-bold text-title">{name}</span>
        <span className="block text-xs leading-4.25">
          {roomCopy.level(level)} {jobs && catalogName(jobs, job_class_id)}
        </span>
      </span>
    </>
  );
}

function Vacancy(condition: Condition) {
  const { data: jobs } = useJobClasses();
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm leading-4.75 font-bold text-accent">
        {jobText(condition.job_class_ids, jobs)}
      </span>
      <span className="block text-xs leading-4.25">
        {levelText(condition) || vacancyCopy.anyLevel}
      </span>
    </span>
  );
}

/** 外觀高 34px，可點範圍仍有 44px。 */
function Action({
  label,
  look,
  children,
  ...props
}: { label: string; look: string } & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} className="flex h-11 shrink-0 items-center" {...props}>
      <span
        className={'rounded-lg px-2.25 text-sm leading-8.5 font-bold whitespace-nowrap ' + look}
      >
        {children}
      </span>
    </button>
  );
}
