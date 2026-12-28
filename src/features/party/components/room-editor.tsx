import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ApiError, errorMessage, keepsIdempotencyKey } from '../../../shared/api';
import { Button } from '../../../shared/ui/button';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { reveal } from '../../../shared/ui/reveal';
import { entryCopy, roomCopy } from '../copy';
import { editCopy as copy, seatCopy } from '../page-copy';
import {
  type Basics,
  basicsOf,
  type Condition,
  conditionRequest,
  editedSeats,
  emptySeat,
  hasEdits,
  noEdits,
  rebaseEdits,
  replaceRequest,
  updateRequest,
  type VacancyEdits,
} from '../draft';
import { usePartyLimits, usePartyWrites, useReadParty } from '../queries';
import { MAX_SLOTS, type Party, type Slot } from '../room';
import { BasicsFields, markInvalid } from './basics-fields';
import { ConditionDialog } from './condition-dialog';
import { SeatAction, SeatRow, VacancyInfo } from './seat-row';

export type Editing = { name: 'settings' | 'vacancies' } | { name: 'slot'; slot: Slot };

interface EditorProps {
  /** 房間目前的內容，視窗開著時仍會更新。 */
  party: Party;
  account: string;
  /** 待審申請的筆數。 */
  applications: number;
  onClose: () => void;
  /** 途中不能再管理房間，沒有送出就要關閉視窗。 */
  onLost: (reason: string) => void;
}

/** 房主修改房間的視窗。多數人只加入隊伍，開啟時才下載。 */
export default function RoomEditor({ editing, ...props }: { editing: Editing } & EditorProps) {
  switch (editing.name) {
    case 'settings':
      return <SettingsDialog {...props} />;
    case 'vacancies':
      return <VacanciesDialog {...props} />;
    case 'slot':
      return <SlotDialog slot={editing.slot} {...props} />;
  }
}

interface Attempt {
  send: () => Promise<unknown>;
  /** 回傳 undefined 代表原因已經標示在欄位。 */
  explain?: (error: unknown) => string | undefined;
  /** 送出前確認能不能儲存。 */
  check?: () => Promise<boolean>;
}

/** 儲存後關閉視窗，失敗時留在視窗說明原因。 */
function useSave({ party, onClose, onLost }: EditorProps) {
  const { seconds } = usePartyLimits();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  /**
   * 沒收到結果的儲存，後端可能已經存好。這時內容固定，也不套用重讀的房間，只能重送或取消。
   * 途中改了內容就會變成另一次修改，開啟時的內容也不能再用來判斷改過什麼。
   */
  const [unsettled, setUnsettled] = useState<Attempt>();

  const closed = party.status === 'CLOSED';
  const lost = closed || !party.viewer.is_manager;
  const stop = useEffectEvent(() => {
    onLost(copy.stopped(closed, !unsettled));
  });
  useEffect(() => {
    // 送出期間還不知道結果，不能說沒有送出。
    if (lost && !pending) stop();
  }, [lost, pending]);

  async function save(attempt: Attempt) {
    const { send, explain = errorMessage, check } = attempt;
    setPending(true);
    setFailure(undefined);
    let sent = unsettled !== undefined;
    try {
      if (sent || !check || (await check())) {
        sent = true;
        await send();
        onClose();
        return;
      }
    } catch (error) {
      setFailure(explain(error));
      if (sent && !isRefused(error)) {
        setUnsettled(keepsIdempotencyKey(error) ? attempt : undefined);
      }
    }
    setPending(false);
  }

  return {
    seconds,
    pending,
    failure: unsettled ? copy.unsettled : failure,
    /** 內容不能修改。 */
    locked: pending || unsettled !== undefined,
    save: (attempt: Attempt) => void save(attempt),
    /** 沒收到結果時，以同一把冪等鍵重送原本的內容，不再檢查欄位。 */
    resend: unsettled && (() => void save(unsettled)),
  };
}

function SettingsDialog(props: EditorProps) {
  const { party, account, applications, onClose } = props;
  const { update } = usePartyWrites();
  const { seconds, pending, failure, locked, save, resend } = useSave(props);
  // 只比對開啟時的內容，途中由其他管理者改過的設定不會被蓋掉。
  const [saved] = useState(() => basicsOf(party));
  const [targetName] = useState(party.target.name);
  const form = useForm<Basics>({ defaultValues: saved });
  const [passwordId, setPasswordId] = useState('');
  const method = useWatch({ control: form.control, name: 'method' });

  function submit(basics: Basics) {
    const changes = updateRequest(saved, basics);
    const password =
      basics.method === 'password' && basics.password
        ? { value: basics.password, id: passwordId }
        : undefined;
    if (!password && !Object.keys(changes).length) {
      onClose();
      return;
    }
    save({
      send: () => update({ partyId: party.id, account }, changes, password),
      explain: (error) => (markInvalid(form, error) ? undefined : errorMessage(error)),
    });
  }

  return (
    <FormDialog
      title={copy.settings}
      submit={seatCopy.save}
      sending={entryCopy.sending}
      error={failure}
      ready
      pending={pending}
      seconds={seconds}
      onSubmit={resend ?? (() => void form.handleSubmit(submit)())}
      onCancel={onClose}
    >
      {saved.method === 'approval' && method !== 'approval' && applications > 0 && (
        <p ref={reveal} role="status" className="text-md leading-5.5 text-danger">
          {copy.willCancel(applications)}
        </p>
      )}
      <BasicsFields
        form={form}
        saved={saved}
        targetName={targetName}
        disabled={locked}
        onPasswordChange={() => {
          setPasswordId(crypto.randomUUID());
        }}
      />
    </FormDialog>
  );
}

function SlotDialog({ slot: opened, ...props }: { slot: Slot } & EditorProps) {
  const { party, account, onClose } = props;
  const read = useReadParty();
  const { updateSlot } = usePartyWrites();
  const { seconds, pending, failure, locked, save, resend } = useSave(props);
  const { slot_order, member } = party.slots.find(({ id }) => id === opened.id) ?? opened;

  function submit(condition: Condition) {
    save({
      send: () =>
        updateSlot(
          { partyId: party.id, account },
          opened.id,
          conditionRequest(party.kind, condition),
        ),
      // 後端允許修改有人的席位，要先確認仍是空位。
      check: async () => {
        const { slots } = await read(party.id, account);
        return !slots.some((slot) => slot.id === opened.id && slot.member);
      },
    });
  }

  return (
    <ConditionDialog
      title={copy.slotTitle(slot_order)}
      submit={seatCopy.save}
      initial={opened}
      quick={party.kind === 'QUICK'}
      // 條件可能已經儲存，結果確定後才說明有人加入。
      taken={member && !locked ? copy.slotTaken(slot_order) : undefined}
      error={failure}
      pending={pending}
      locked={locked}
      seconds={seconds}
      onSave={resend ?? submit}
      onCancel={onClose}
    />
  );
}

type SeatRef = Pick<ReturnType<typeof editedSeats>[number], 'id' | 'order'>;

function VacanciesDialog(props: EditorProps) {
  const { party, account, onClose } = props;
  const { replaceSlots } = usePartyWrites();
  const { seconds, pending, failure, locked, save, resend } = useSave(props);
  /** 修改所根據的名單。送出時由後端比對，期間變動過就不會儲存。 */
  const [base, setBase] = useState(party);
  const [edits, setEdits] = useState(noEdits);
  /** 編輯途中有人加入的席位，再次送出前都要說明。 */
  const [joined, setJoined] = useState<string[]>([]);
  /** 設定條件的席位。batch 記下開啟時的編號，途中名單變動也不會套用到別的席位。 */
  const [view, setView] = useState<{ condition: string } | { batch: SeatRef[] }>();

  // 送出期間名單會先更新成儲存後的樣子，等結果確定再套用。
  if (party.revision !== base.revision && !locked) {
    const vacant = base.slots.filter(({ member }) => !member).map(({ id }) => id);
    setBase(party);
    setEdits(rebaseEdits(edits, party.slots));
    setJoined([
      ...joined,
      ...party.slots.flatMap(({ id, member }) => (member && vacant.includes(id) ? [id] : [])),
    ]);
  }

  const seats = editedSeats(base.slots, edits);
  const vacancies = seats.filter(({ occupied }) => !occupied);
  const orders = base.slots.flatMap(({ id, member, slot_order }) =>
    member && joined.includes(id) ? [slot_order] : [],
  );
  const quick = party.kind === 'QUICK';

  // 按下的按鈕隨著席位消失後，焦點留在視窗內。
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) list.current?.focus({ preventScroll: true });
  }, [seats.length, vacancies.length]);

  function change(next: Partial<VacancyEdits>) {
    // 設定途中剛有人加入的席位不套用。
    setEdits(rebaseEdits({ ...edits, ...next }, base.slots));
    setView(undefined);
  }
  function setConditions(ids: string[], condition: Condition) {
    change({
      conditions: { ...edits.conditions, ...Object.fromEntries(ids.map((id) => [id, condition])) },
    });
  }
  function closeView() {
    setView(undefined);
  }

  if (view && 'batch' in view) {
    return (
      <ConditionDialog
        title={seatCopy.batchTitle}
        submit={seatCopy.apply}
        initial={emptySeat}
        seats={view.batch.map(({ order }) => order)}
        quick={quick}
        onSave={(condition, chosen) => {
          setConditions(
            view.batch.flatMap(({ id, order }) => (chosen.includes(order) ? [id] : [])),
            condition,
          );
        }}
        onCancel={closeView}
      />
    );
  }
  const target = view && vacancies.find(({ id }) => id === view.condition);
  if (target) {
    return (
      <ConditionDialog
        title={seatCopy.conditionTitle(target.order)}
        submit={seatCopy.save}
        initial={target}
        quick={quick}
        onSave={(condition) => {
          setConditions([target.id], condition);
        }}
        onCancel={closeView}
      />
    );
  }

  return (
    <FormDialog
      title={copy.vacancies}
      submit={seatCopy.save}
      sending={entryCopy.sending}
      error={orders.length ? copy.joined(orders) : failure}
      ready={hasEdits(base, edits)}
      pending={pending}
      seconds={seconds}
      onSubmit={
        resend ??
        (() => {
          setJoined([]);
          save({
            send: () => replaceSlots({ partyId: party.id, account }, replaceRequest(base, edits)),
            explain: (error) => (isOutdated(error) ? copy.outdated : errorMessage(error)),
          });
        })
      }
      onCancel={onClose}
    >
      <fieldset disabled={locked} className="min-w-0">
        <div ref={list} tabIndex={-1} className="outline-none">
          <div className="-mt-2 flex min-h-11 items-center justify-between text-md font-bold">
            <h3>
              {copy.count} <span className="ml-1">{vacancies.length}</span>
            </h3>
            {vacancies.length > 1 && (
              <button
                type="button"
                className="-mr-2 min-h-11 px-2.5 text-accent disabled:text-muted"
                onClick={() => {
                  setView({ batch: vacancies });
                }}
              >
                {seatCopy.batch}
              </button>
            )}
          </div>
          <ul aria-label={copy.count} className="grid grid-cols-1 gap-1.5">
            {vacancies.map(({ id, order, is_open, ...condition }) => (
              <SeatRow key={id} order={order}>
                <VacancyInfo {...condition} shut={!is_open} />
                <SeatAction
                  label={roomCopy.atSlot(copy.remove, order)}
                  look="text-danger"
                  onClick={() => {
                    change(
                      edits.added.includes(id)
                        ? { added: edits.added.filter((other) => other !== id) }
                        : { removed: [...edits.removed, id] },
                    );
                  }}
                >
                  {copy.remove}
                </SeatAction>
                <SeatAction
                  label={roomCopy.atSlot(seatCopy.condition, order)}
                  look="bg-selected text-accent"
                  onClick={() => {
                    setView({ condition: id });
                  }}
                >
                  {seatCopy.condition}
                </SeatAction>
              </SeatRow>
            ))}
          </ul>
          {seats.length < MAX_SLOTS && (
            <Button
              variant="secondary"
              className="mt-1.5 w-full enabled:text-title"
              onClick={() => {
                change({ added: [...edits.added, crypto.randomUUID()] });
              }}
            >
              ＋ {copy.add}
            </Button>
          )}
        </div>
      </fieldset>
    </FormDialog>
  );
}

/** 後端先檢查登入、次數與管理資格，被擋下時這次沒有儲存，但仍不知道前一次的結果。 */
function isRefused(error: unknown) {
  return (
    error instanceof ApiError &&
    !error.replayed &&
    ([401, 403, 429].includes(error.status) || error.code === 'PARTY_NOT_FOUND')
  );
}

/** 名單在編輯期間變動過，後端沒有儲存任何修改。 */
function isOutdated(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.code === 'PARTY_SLOT_CONFLICT' || error.code === 'PARTY_REVISION_CONFLICT')
  );
}
