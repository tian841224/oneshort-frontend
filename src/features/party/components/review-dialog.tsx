import { ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { formatPast } from '../../../shared/time/schedule';
import { useOnline } from '../../../shared/ui/connectivity';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { roomCopy } from '../copy';
import type { Operation } from '../hooks/use-operation';
import { reviewCopy as copy, seatCopy } from '../page-copy';
import type { useApplicationQueue } from '../page-queries';
import { usePartyLimits, usePartyWrites } from '../queries';
import type { Application, Party } from '../room';
import { conditionText, type Jobs } from '../vacancy';
import { CharacterInfo } from './character-options';
import { SlotAction } from './slot-action';

type Queue = ReturnType<typeof useApplicationQueue>;

/** 上下各縮 10px，可點高度 44px 而不增加列高。 */
const linkStyle =
  '-my-2.5 flex h-11 shrink-0 items-center gap-1 text-md font-bold text-accent disabled:text-muted lg:text-base';

function Reload({ queue: { error, errorUpdatedAt, refetch } }: { queue: Queue }) {
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(error, errorUpdatedAt));
  return (
    <button
      type="button"
      className={linkStyle}
      disabled={!online || seconds > 0}
      onClick={() => void refetch()}
    >
      {seconds ? commonCopy.retryIn(seconds) : copy.reload}
    </button>
  );
}

/**
 * 「待審申請」入口，沒有待審申請時不顯示。讀取失敗而沒有申請可以顯示時改為重新載入，
 * 包含先前讀到沒有人申請，避免房主以為之後也沒有人申請。
 */
export function ReviewEntry({
  queue,
  disabled,
  onOpen,
}: {
  queue: Queue;
  disabled: boolean;
  onOpen: () => void;
}) {
  const count = queue.data?.length ?? 0;
  if (!count) return queue.isError && <Reload queue={queue} />;
  return (
    <button type="button" className={linkStyle} disabled={disabled} onClick={onOpen}>
      {copy.entry(count)}
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

/** 失敗原因以申請人的名字說明。共用的錯誤文案是對申請人自己說的，不能沿用。 */
function reason(error: unknown, name: string) {
  switch (error instanceof ApiError && error.code) {
    case 'PARTY_APPLICATION_NOT_PENDING':
    case 'PARTY_APPLICATION_NOT_FOUND':
      return copy.handled(name);
    case 'PARTY_NO_COMPATIBLE_SLOT':
      return copy.noSlot(name);
    case 'PARTY_APPLICANT_UNAVAILABLE':
      return copy.unavailable(name);
    case 'PARTY_KICK_LIMIT_REACHED':
      return copy.kicked(name);
    default:
      return errorMessage(error);
  }
}

interface Result {
  character: Application['character'];
  joined: boolean;
}

function outcome({ character: { id, name }, joined }: Result, slots: Party['slots']) {
  if (!joined) return copy.elsewhere(name);
  // 席位由後端安排，不一定是申請時選的那一席。
  const seat = slots.find(({ member }) => member?.character?.id === id);
  return copy.accepted(name, seat && seatCopy.order(seat.slot_order));
}

/** 逐筆審核申請。處理完留在視窗，說明結果後可以接著處理下一筆。 */
export function ReviewDialog({
  party,
  account,
  jobs,
  queue,
  operation: { run, close, pending = false, text: failure },
}: {
  party: Party;
  account: string;
  jobs: Jobs;
  queue: Queue;
  operation: Operation;
}) {
  const { review } = usePartyWrites();
  const { seconds } = usePartyLimits();
  const online = useOnline();
  const applications = queue.data ?? [];
  const [result, setResult] = useState<Result>();

  async function submit({ id, character }: Application, action: 'accept' | 'reject') {
    setResult(undefined);
    const { name } = character;
    let accepted: Result | undefined;
    const succeeded = await run({
      send: async () => {
        const status = await review({ partyId: party.id, account }, id, action);
        if (action === 'accept') accepted = { character, joined: status === 'ACCEPTED' };
      },
      done: () => (accepted ? outcome(accepted, []) : copy.rejected(name)),
      explain: (error) => reason(error, name),
      stay: true,
    });
    if (succeeded) setResult(accepted);
  }

  const text = result && outcome(result, party.slots);

  // 按下的按鈕停用或隨著申請消失後，焦點留在視窗內。
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) content.current?.focus({ preventScroll: true });
  }, [pending, applications.length]);

  return (
    <ResponsiveDialog open mode="compact" title={copy.title} busy={pending} onClose={close}>
      <div ref={content} tabIndex={-1} className="text-md leading-5.5 outline-none">
        <div role="status">
          {text && <p className="mb-3 text-danger">{text}</p>}
          {!online && <p className="mb-3 text-danger">{commonCopy.offline}</p>}
        </div>
        {failure && (
          <p role="alert" className="mb-3 text-danger">
            {failure}
          </p>
        )}
        {seconds > 0 && <p className="mb-3 text-danger">{commonCopy.retryIn(seconds)}</p>}
        {applications.length === 0 &&
          (queue.isError ? <Reload queue={queue} /> : <p className="text-muted">{copy.empty}</p>)}
        <ul className="grid gap-2">
          {applications.map((application) => {
            const { id, character, created_at, preferred_slot_id } = application;
            const slot = party.slots.find((item) => item.id === preferred_slot_id);
            const disabled = pending || !online || seconds > 0;
            return (
              <li key={id} className="rounded-row bg-nav px-2.5 pt-3 pb-1.5">
                <div className="flex items-center gap-2.5">
                  <CharacterInfo {...character} other />
                  <time
                    dateTime={created_at}
                    className="self-start text-xs leading-5.25 text-muted"
                  >
                    {formatPast(created_at)}
                  </time>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 text-sm leading-4.75">
                    {slot && seatCopy.order(slot.slot_order) + ' · ' + conditionText(slot, jobs)}
                  </span>
                  <SlotAction
                    label={roomCopy.toward(copy.reject, character.name)}
                    look="plain"
                    disabled={disabled}
                    onClick={() => void submit(application, 'reject')}
                  >
                    {copy.reject}
                  </SlotAction>
                  <SlotAction
                    label={roomCopy.toward(copy.accept, character.name)}
                    look="primary"
                    disabled={disabled}
                    onClick={() => void submit(application, 'accept')}
                  >
                    {copy.accept}
                  </SlotAction>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </ResponsiveDialog>
  );
}
