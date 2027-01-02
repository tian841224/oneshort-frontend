import { useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../../shared/api';
import { ERROR_MESSAGES } from '../../../shared/i18n/error-messages';
import {
  confirmedMe,
  type OwnCharacter,
  useMe,
  useOwnCharacters,
  useRequestIdentity,
} from '../../identity';
import { partyKeys, watchPartyEntry } from '../access';
import { createCopy, entryCopy as copy, lobbyCopy } from '../copy';
import {
  NotSent,
  type Password,
  usePartyLimits,
  usePartyWrites,
  useQuickJoin,
  useReadParty,
  useRefreshLists,
} from '../queries';
import { isPartyLeader, needsApplication, type Party, type Slot, spareCharacters } from '../room';
import { fitsSlot, type LobbyFilters } from '../rules';

/** 使用者按下一次按鈕所進行的操作，包含途中的密碼與選角視窗。 */
interface Operation {
  account: string;
  stop?: () => void;
  /** 正在等待已送出的請求。撤銷通知不中斷，照後端的結果導頁或說明。 */
  sent?: boolean;
  /** 身分變動、離開畫面或開始其他操作後就作廢，之後的結果都不採用。 */
  live: () => boolean;
  /** 等待結果。操作已作廢時丟出錯誤，不再執行後面的步驟。 */
  wait: <T>(result: Promise<T>) => Promise<T>;
}

type Writes = ReturnType<typeof usePartyWrites>;

/** 沒有密碼時先試一次，後端要求密碼才開啟視窗，再帶著密碼重做。沒有完成時回傳要顯示的原因。 */
type Action = (operation: Operation, password?: Password) => Promise<string | undefined>;

type Step =
  | {
      kind: 'password';
      /** 先前的密碼驗證已失效。 */
      expired: boolean;
      submit: (password: Password) => Promise<void>;
    }
  | {
      kind: 'character';
      applying: boolean;
      characters: OwnCharacter[];
      confirm: (character: OwnCharacter) => void;
    };

/** 送出一次請求並等待結果。送出前撤銷仍會作廢。 */
async function send<T>(
  operation: Operation,
  partyId: string,
  request: (target: Parameters<Writes['visit']>[0]) => Promise<T>,
) {
  const { account, live, wait } = operation;
  function onSend() {
    operation.sent = true;
  }
  try {
    return await wait(request({ partyId, account, live, onSend }));
  } finally {
    operation.sent = false;
  }
}

/** account 是發起操作的帳號。 */
type Owned<T> = T & { account: string | undefined };

/**
 * 進房、入席、申請與快速加入的共用流程，大廳與房間頁都使用。指定房間時每次都先重讀房間，再依當下的資格決定。
 * onEntered 在取得看房、入隊或待審資格後呼叫。
 */
export function usePartyEntry(onEntered: (partyId: string) => void) {
  const client = useQueryClient();
  const me = confirmedMe(useMe());
  const own = useOwnCharacters();
  const request = useRequestIdentity();
  const read = useReadParty();
  const write = usePartyWrites();
  const refreshLists = useRefreshLists();
  const { mutateAsync: sendQuick } = useQuickJoin();
  const { seconds } = usePartyLimits();
  /** 送出中的房間與失敗的房間。快速加入沒有指定房間，partyId 為 undefined。 */
  const [busy, setBusy] = useState<Owned<{ partyId: string | undefined }>>();
  const [failure, setFailure] = useState<Owned<{ partyId: string | undefined; text: string }>>();
  const [step, setStep] = useState<Owned<Step>>();
  const running = useRef<Operation>(undefined);

  function stop() {
    running.current?.stop?.();
    running.current = undefined;
  }
  function cancel() {
    stop();
    setBusy(undefined);
    setStep(undefined);
  }

  // 換人、登出或重新確認身分時，操作立即作廢並清除畫面，回到原帳號也要重新操作。
  // 視窗的函式可能帶著輸入過的密碼，不能只是隱藏。
  const current = me?.account.id;
  if (busy && busy.account !== current) setBusy(undefined);
  if (failure && failure.account !== current) setFailure(undefined);
  if (step && step.account !== current) setStep(undefined);
  useLayoutEffect(() => {
    // 建立訪客後接續的操作，會比畫面更早取得新的帳號。
    if (running.current?.account !== current) stop();
  }, [current]);
  useLayoutEffect(() => {
    if (!busy && !step) running.current?.stop?.();
  }, [busy, step]);
  useLayoutEffect(
    () => () => {
      stop();
    },
    [],
  );

  function begin(account: string) {
    stop();
    const operation: Operation = {
      account,
      live: () => running.current === operation,
      wait: async (result) => {
        const value = await result;
        if (!operation.live()) throw new Error('操作已作廢');
        return value;
      },
    };
    running.current = operation;
    return operation;
  }

  function report(
    account: string | undefined,
    partyId: string | undefined,
    text: string | undefined,
  ) {
    setFailure(text === undefined ? undefined : { account, partyId, text });
  }

  function fail(account: string | undefined, partyId: string | undefined, error: unknown) {
    report(account, partyId, errorMessage(error));
  }

  function askPassword(
    operation: Operation,
    partyId: string | undefined,
    action: Action,
    expired: boolean,
  ) {
    const { account, wait } = operation;
    const asking: Owned<Step> = {
      account,
      kind: 'password',
      expired,
      submit: async (password) => {
        if (!operation.live()) return;
        let text;
        try {
          text = await wait(action(operation, password));
        } catch (error) {
          if (!operation.live()) return;
          if (!(error instanceof ApiError) || error.code !== 'PARTY_NOT_FOUND') throw error;
          cancel();
          fail(account, partyId, error);
          return;
        }
        // 接著要選角色時，視窗已經換成選擇角色。
        setStep((open) => (open === asking ? undefined : open));
        report(account, partyId, text);
      },
    };
    setStep(asking);
  }

  async function run(
    account: string,
    partyId: string,
    action: Action,
    blocked?: 'locked' | 'expired',
  ) {
    const operation = begin(account);
    // 退回大廳後的操作不是從預覽開始，換預覽時不能清除原因。
    const place = blocked ? undefined : partyId;
    // 拒絕的可能正是這次進房。撤下原操作後仍要向使用者說明原因。
    operation.stop = watchPartyEntry(client, account, partyId, (error) => {
      if (operation.sent) return;
      cancel();
      if (error) {
        fail(account, place, error);
        refreshLists();
      }
    });
    report(account, place, undefined);
    setBusy({ account, partyId });
    try {
      report(account, place, await operation.wait(action(operation)));
    } catch (error) {
      if (!operation.live()) return;
      if (error instanceof ApiError && error.code === 'PARTY_PASSWORD_REQUIRED') {
        askPassword(operation, place, action, blocked === 'expired');
      } else {
        fail(account, place, error);
        // 列表顯示的房間可能已經關閉或變更。
        refreshLists();
      }
    } finally {
      if (operation.live()) setBusy(undefined);
    }
  }

  /**
   * 公會房不能看房，改成只驗證密碼。讀不到房間時不知道是不是公會房，因此一律先嘗試進房，
   * 後端在比對密碼前就會拒絕公會房，不會多算一次錯誤。輸入期間取消密碼時直接進入。
   */
  async function visit(
    operation: Operation,
    partyId: string,
    visitor: Parameters<typeof write.visit>[1],
  ) {
    const { password } = visitor;
    try {
      await send(operation, partyId, (target) => write.visit(target, visitor));
    } catch (error) {
      if (!password || !(error instanceof ApiError) || error.code !== 'PARTY_JOIN_METHOD_INVALID')
        throw error;
      // 遭拒後的重讀還是要求密碼的結果。比驗證晚到時會被當成最新內容，進入房間後又被退回大廳。
      await client.cancelQueries({
        queryKey: [...partyKeys.detail(partyId), operation.account],
      });
      await send(operation, partyId, (target) => write.verify(target, password)).catch(
        (refusal: unknown) => {
          if (!(refusal instanceof ApiError) || refusal.code !== 'PARTY_PASSWORD_NOT_REQUIRED')
            throw refusal;
        },
      );
    }
  }

  async function occupy(
    operation: Operation,
    party: Party,
    slot: Slot,
    character: OwnCharacter,
    password?: Password,
  ) {
    if (isPartyLeader(party, own)) {
      await send(operation, party.id, (target) =>
        write.updateSlot(target, slot.id, { character_id: character.id }),
      );
      onEntered(party.id);
      return undefined;
    }
    // 申請一律要附上密碼。直接入席時，入隊後改過密碼的隊員也要重新附上。
    const entrant = { characterId: character.id, password };
    if (needsApplication(party, own)) {
      const status = await send(operation, party.id, (target) =>
        write.apply(target, slot.id, entrant),
      );
      // 沒有成為待審，也沒有入隊，不能當成成功。
      if (status === 'CANCELLED') return ERROR_MESSAGES.PARTY_ACTIVITY_CONFLICT;
    } else {
      await send(operation, party.id, (target) => write.join(target, slot.id, entrant));
    }
    onEntered(party.id);
    return undefined;
  }

  /** 目前角色可以加入就直接使用。其他角色有多個可以加入時才詢問。 */
  async function choose(
    operation: Operation,
    party: Party,
    slot: Slot,
    characters: OwnCharacter[],
    password?: Password,
  ) {
    const [first] = characters;
    const character =
      characters.find(({ id }) => id === me?.character?.id) ??
      (characters.length === 1 ? first : undefined);
    if (character) return occupy(operation, party, slot, character, password);
    const { account } = operation;
    // 在大廳要等詳情回來才知道是房主替分身選角，確認後仍由席位寫入核對管理權。
    if (isPartyLeader(party, own)) {
      operation.stop?.();
      operation.stop = watchPartyEntry(client, account, party.id, cancel, true);
    }
    setStep({
      account,
      kind: 'character',
      applying: needsApplication(party, own),
      characters,
      confirm: (chosen) => {
        if (!operation.live()) return;
        setStep(undefined);
        void run(account, party.id, (next, again = password) =>
          occupy(next, party, slot, chosen, again),
        );
      },
    });
    return undefined;
  }

  async function joinAny(
    { account, character }: Parameters<NonNullable<Parameters<typeof request>[0]>>[0],
    filters: LobbyFilters,
  ) {
    const { id, kind } = account;
    const { live, wait } = begin(id);
    setBusy({ account: id, partyId: undefined });
    try {
      onEntered(
        (await wait(sendQuick({ account: id, kind, character: character?.id, live, filters })))
          .party_id,
      );
    } catch (error) {
      if (!live()) return;
      if (error instanceof NotSent) {
        report(id, undefined, error.message);
      } else if (error instanceof ApiError && error.code === 'PARTY_NO_COMPATIBLE_SLOT') {
        report(id, undefined, lobbyCopy.noQuickMatch);
      } else {
        fail(id, undefined, error);
      }
    } finally {
      if (live()) setBusy(undefined);
    }
  }

  return {
    account: current,
    busyId: busy?.partyId,
    failure,
    /** 操作太頻繁時，距離可以再送出的秒數。 */
    seconds,
    step,
    quickJoining: busy !== undefined && busy.partyId === undefined,
    /** 正在送出，或等待使用者輸入密碼、選擇角色。 */
    active: busy !== undefined || step !== undefined,
    cancel,
    clear: () => {
      setFailure(undefined);
    },
    /** 收起或換一間預覽時使用，只清除屬於某間房的原因。 */
    clearRoom: () => {
      setFailure((shown) => (shown?.partyId === undefined ? shown : undefined));
    },
    /** 同一個畫面的其他操作與進房流程共用一則原因，只顯示最近一次的結果。 */
    report: (partyId: string, text: string) => {
      report(current, partyId, text);
    },
    fail: (partyId: string, error: unknown) => {
      fail(current, partyId, error);
    },
    /**
     * 進入房間看房。已有資格時不重新進房，避免再次要求密碼。
     * blocked 是在房間頁看不到內容而退回大廳的原因。
     */
    enter: (partyId: string, blocked?: 'locked' | 'expired') => {
      setFailure(undefined);
      request(
        ({ account, character }) => {
          const enter: Action = async (operation, password) => {
            if (password === undefined) {
              // 沒有目前角色就無法送出進房，密碼房不先要求輸入密碼。
              const party = await operation.wait(
                read(partyId, account.id).catch((error: unknown) => {
                  const locked =
                    error instanceof ApiError && error.code === 'PARTY_PASSWORD_REQUIRED';
                  if (locked && !character) return undefined;
                  throw error;
                }),
              );
              // 公會房沒有看房身分，讀得到就能直接進入。
              if (party && (party.scope === 'GUILD' || Object.values(party.viewer).some(Boolean))) {
                onEntered(partyId);
                return undefined;
              }
            }
            if (!character) return ERROR_MESSAGES.IDENTITY_CURRENT_CHARACTER_REQUIRED;
            await visit(operation, partyId, { characterId: character.id, password });
            onEntered(partyId);
            return undefined;
          };
          void run(account.id, partyId, enter, blocked);
        },
        'quick',
        // 使用者原本開啟的是房間頁，前往 Discord 登入後回到同一間房。
        blocked && '/parties/' + partyId,
      );
    },
    /** 建立房間前先確認身分，有目前角色才呼叫 open。open 失敗時說明無法開啟。 */
    create: (open: () => Promise<void>) => {
      setFailure(undefined);
      request(({ account, character }) => {
        if (character) {
          open().catch(() => {
            report(account.id, undefined, createCopy.unavailable);
          });
        } else {
          report(account.id, undefined, ERROR_MESSAGES.IDENTITY_CURRENT_CHARACTER_REQUIRED);
        }
      });
    },
    /** 由後端依篩選條件挑選房間並入席。 */
    quickJoin: (filters: LobbyFilters) => {
      setFailure(undefined);
      request((actor) => {
        void joinAny(actor, filters);
      });
    },
    /** 從大廳加入。列表沒有席位 ID，先讀房間再找到同一席。 */
    joinAt: (partyId: string, slotOrder: number) => {
      const visitor = me?.character ?? own?.[0];
      if (!me || !own || !visitor) return;
      const account = me.account.id;
      void run(account, partyId, async (operation, password) => {
        const { wait } = operation;
        if (password) {
          await send(operation, partyId, (target) =>
            write.visit(target, { characterId: visitor.id, password }),
          );
        }
        const party = await wait(read(partyId, account));
        // 首次詳情可能已經關房，隊長仍有管理者標記，但不能再操作席位。
        if (party.status === 'CLOSED') return copy.closed;
        const slot = party.slots.find(({ slot_order }) => slot_order === slotOrder);
        if (!slot?.is_open || slot.member) return copy.slotTaken;
        const fitting = spareCharacters(party, own).filter(
          (item) => isPartyLeader(party, own) || fitsSlot(item, slot),
        );
        if (fitting.length) return choose(operation, party, slot, fitting, password);
        if (!party.viewer.is_member) return copy.noFit;
        onEntered(partyId);
        return undefined;
      });
    },
    /** 在房間頁加入指定的席位，characters 是可以加入的角色。 */
    joinSlot: (party: Party, slot: Slot, characters: OwnCharacter[]) => {
      if (!me) return;
      const account = me.account.id;
      void run(account, party.id, (operation, password) =>
        choose(operation, party, slot, characters, password),
      );
    },
  };
}

export type PartyEntry = ReturnType<typeof usePartyEntry>;
