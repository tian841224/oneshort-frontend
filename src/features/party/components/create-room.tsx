import { replaceEqualDeep } from '@tanstack/react-query';
import { Activity, useLayoutEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ApiError, errorMessage } from '../../../shared/api';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { type OwnCharacter, useKnowsOwnCharacters, useOwnCharacters } from '../../identity';
import { createCopy, entryCopy } from '../copy';
import { formCopy as copy, guildPartyCopy, seatCopy } from '../page-copy';
import { type Basics, createRequest, emptyBasics, emptySeat, type Seat } from '../draft';
import { useCreateParty, usePartyLimits } from '../queries';
import { MAX_SLOTS } from '../room';
import { BasicsFields, markInvalid } from './basics-fields';
import { CharacterInfo, CharacterOptions, type Choice } from './character-options';
import { ConditionDialog } from './condition-dialog';
import { SeatEditor } from './seat-editor';

type View =
  | { name: 'basics' | 'seats' | 'batch' }
  | { name: 'condition' | 'choose'; order: number }
  | { name: 'remove'; order: number; character: OwnCharacter };

/** 要建立公會隊伍的公會。 */
export interface GuildTarget {
  id: string;
  name: string;
  /** 確認本人仍是這個公會的成員才呼叫 send。 */
  create: (send: () => Promise<string>) => Promise<string>;
}

/**
 * 建立房間的視窗。關閉後保留內容，再次開啟時接著填，卸載才清空。
 * 設定席位的視窗取代原本的視窗，關閉後回到第二步。有 guild 時建立公會隊伍。
 */
export default function CreateRoom({
  leader,
  guest,
  guild,
  open,
  hidden = false,
  disabled = false,
  onCreated,
  onClose,
}: {
  leader: Choice;
  guest: boolean;
  guild?: GuildTarget | undefined;
  open: boolean;
  /** 暫時收起，設定到一半的席位條件也保留。 */
  hidden?: boolean;
  /** 還在確認資格，暫時不能送出。 */
  disabled?: boolean;
  onCreated: (partyId: string) => void;
  onClose: () => void;
}) {
  const own = useOwnCharacters();
  const known = useKnowsOwnCharacters();
  const [seen, setSeen] = useState<OwnCharacter[]>([]);
  // 讀不到清單不代表分身不能用，席位照最後讀到的清單顯示與送出。
  // 改成別的內容會換新的冪等鍵，上一次其實已建立時就會多一間房。
  const latest = known && own ? replaceEqualDeep(seen, own) : seen;
  if (latest !== seen) setSeen(latest);
  const send = useCreateParty();
  const { seconds } = usePartyLimits();
  const form = useForm<Basics>({ defaultValues: emptyBasics });
  const quick = useWatch({ control: form.control, name: 'kind' }) === 'QUICK';
  const [passwordId, setPasswordId] = useState('');
  /** 固定保留六席，縮減後再加回來時恢復原本的條件。第一席是房主。 */
  const [seats, setSeats] = useState(() => Array.from({ length: MAX_SLOTS }, () => emptySeat));
  const [size, setSize] = useState(MAX_SLOTS);
  const [blocked, setBlocked] = useState(false);
  const [view, setView] = useState<View>({ name: 'basics' });
  const [chosen, choose] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  const live = useRef(false);
  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  if (!open) return null;

  // 開啟期間可能在其他分頁停用或改用其他角色，不符合的不列出，也不送出。
  const usable = ({ id, is_active }: OwnCharacter) => is_active && id !== leader.id;
  const others = own?.filter(usable) ?? [];
  const occupantOf = ({ character_id }: Seat) =>
    latest.filter(usable).find(({ id }) => id === character_id);
  const shown = seats.slice(0, size);
  const spare = others.filter(({ id }) => !shown.some(({ character_id }) => character_id === id));
  const choice = spare.find(({ id }) => id === chosen);

  function show(next: View) {
    setBlocked(false);
    setFailure(undefined);
    setView(next);
  }
  function backToSeats() {
    show({ name: 'seats' });
  }
  function change(orders: number[], values: Partial<Seat>) {
    setSeats(
      seats.map((seat, index) => (orders.includes(index + 1) ? { ...seat, ...values } : seat)),
    );
    backToSeats();
  }

  function report(error: unknown) {
    if (markInvalid(form, error)) {
      show({ name: 'basics' });
      return;
    }
    const errors = error instanceof ApiError ? error.errors : [];
    const seat = errors.find(({ field }) => field.startsWith('slots['));
    const order = Number(/^slots\[(\d+)\]/.exec(seat?.field ?? '')?.[1]) + 1;
    setFailure(
      seat && order
        ? seatCopy.invalid(order, seat.message ?? errorMessage(error))
        : errorMessage(error),
    );
  }

  async function create() {
    const basics = form.getValues();
    setBlocked(false);
    setPending(true);
    setFailure(undefined);
    try {
      const room = {
        body: createRequest(
          basics,
          leader.id,
          shown.map((seat) => ({ ...seat, character_id: occupantOf(seat)?.id ?? null })),
          guild?.id,
        ),
        ...(basics.method === 'password' && {
          password: { value: basics.password, id: passwordId },
        }),
      };
      const partyId = await (guild ? guild.create(() => send(room)) : send(room));
      // 等待期間換帳號或離開大廳時，不再進入房間。
      if (live.current) onCreated(partyId);
    } catch (error) {
      setPending(false);
      report(error);
    }
  }

  function content() {
    switch (view.name) {
      case 'basics':
        return (
          <FormDialog
            title={guild ? guildPartyCopy.title : createCopy.create}
            submit={quick ? createCopy.create : copy.next}
            sending={entryCopy.sending}
            error={failure}
            ready
            pending={pending}
            seconds={quick ? seconds : 0}
            onSubmit={() => {
              void form.handleSubmit(quick ? create : backToSeats)();
            }}
            onCancel={onClose}
          >
            {guild && (
              <p className="text-md leading-5.5">{guildPartyCopy.visibility(guild.name)}</p>
            )}
            <BasicsFields
              form={form}
              guest={guest}
              guild={guild !== undefined}
              disabled={pending}
              onPasswordChange={() => {
                setPasswordId(crypto.randomUUID());
              }}
            />
          </FormDialog>
        );
      case 'seats':
        return (
          <FormDialog
            title={seatCopy.title}
            submit={createCopy.create}
            sending={entryCopy.sending}
            cancel={copy.back}
            error={failure}
            ready={!disabled}
            pending={pending}
            seconds={seconds}
            onSubmit={() => void create()}
            onCancel={() => {
              show({ name: 'basics' });
            }}
            onClose={onClose}
          >
            <SeatEditor
              leader={leader}
              seats={shown.slice(1).map((seat) => ({ ...seat, occupant: occupantOf(seat) }))}
              canAdd={spare.length > 0}
              blocked={blocked}
              disabled={pending}
              onResize={(next) => {
                const last = shown.at(-1);
                const occupied =
                  next < size && last !== undefined && occupantOf(last) !== undefined;
                setBlocked(occupied);
                if (!occupied) setSize(next);
              }}
              onBatch={() => {
                show({ name: 'batch' });
              }}
              onCondition={(order) => {
                show({ name: 'condition', order });
              }}
              onAdd={(order) => {
                const [first, second] = spare;
                if (!first) return;
                if (!second) {
                  change([order], { character_id: first.id });
                  return;
                }
                choose(first.id);
                show({ name: 'choose', order });
              }}
              onRemove={(order, character) => {
                show({ name: 'remove', order, character });
              }}
            />
          </FormDialog>
        );
      case 'condition':
        return (
          <ConditionDialog
            title={seatCopy.conditionTitle(view.order)}
            submit={seatCopy.save}
            initial={seats[view.order - 1] ?? emptySeat}
            onSave={(condition) => {
              change([view.order], condition);
            }}
            onCancel={backToSeats}
          />
        );
      case 'batch':
        return (
          <ConditionDialog
            title={seatCopy.batchTitle}
            submit={seatCopy.apply}
            initial={emptySeat}
            seats={shown.flatMap((seat, index) => (index && !occupantOf(seat) ? [index + 1] : []))}
            onSave={(condition, orders) => {
              change(orders, condition);
            }}
            onCancel={backToSeats}
          />
        );
      case 'choose':
        return (
          <FormDialog
            title={seatCopy.chooseTitle}
            submit={seatCopy.confirm}
            sending={seatCopy.confirm}
            ready={choice !== undefined}
            pending={false}
            seconds={0}
            onSubmit={() => {
              if (choice) change([view.order], { character_id: choice.id });
            }}
            onCancel={backToSeats}
          >
            <CharacterOptions
              question={seatCopy.choose(view.order)}
              characters={spare}
              value={chosen}
              onChange={choose}
            />
          </FormDialog>
        );
      case 'remove':
        return (
          <FormDialog
            title={seatCopy.removeTitle}
            submit={seatCopy.remove}
            sending={seatCopy.remove}
            destructive
            ready
            pending={false}
            seconds={0}
            onSubmit={() => {
              change([view.order], { character_id: null });
            }}
            onCancel={backToSeats}
          >
            <div className="grid gap-3 text-md leading-5.5">
              <p className="text-danger">{seatCopy.removeQuestion}</p>
              <div className="flex min-h-16 items-center gap-3 rounded-row bg-current-role p-2.5">
                <CharacterInfo {...view.character} seat={seatCopy.order(view.order)} />
              </div>
            </div>
          </FormDialog>
        );
    }
  }
  return <Activity mode={hidden ? 'hidden' : 'visible'}>{content()}</Activity>;
}
