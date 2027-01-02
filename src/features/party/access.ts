import type { InfiniteData, Query, QueryClient, QueryKey } from '@tanstack/react-query';
import { ApiError, canRead, outdateReads } from '../../shared/api';
import { refetchType } from '../../shared/realtime';
import type { OwnApplication, Participation, Party, Room } from './room';
import type { LobbyFilters } from './rules';

export const partyKeys = {
  all: () => ['party'] as const,
  lists: () => ['party', 'list'] as const,
  list: (filters: LobbyFilters) => [...partyKeys.lists(), filters] as const,
  /** 各公會的隊伍清單，只有成員讀得到。 */
  guilds: () => [...partyKeys.lists(), 'guild'] as const,
  guild: (guildId: string) => [...partyKeys.guilds(), guildId] as const,
  mine: () => ['party', 'mine'] as const,
  myRooms: () => [...partyKeys.mine(), 'rooms'] as const,
  myApplications: () => [...partyKeys.mine(), 'applications'] as const,
  myHistory: () => [...partyKeys.mine(), 'history'] as const,
  details: () => ['party', 'detail'] as const,
  detail: (partyId: string) => [...partyKeys.details(), partyId] as const,
  /** 這間房的所有申請，包含本人送出的與 queue。 */
  applications: (partyId: string) => ['party', 'applications', partyId] as const,
  queue: (partyId: string) => [...partyKeys.applications(partyId), 'queue'] as const,
  idleWarnings: () => ['party', 'idle-warnings'] as const,
  writeRetryAt: () => ['party', 'write-retry-at'] as const,
  passwordRetryAt: () => ['party', 'password-retry-at'] as const,
};

/** 查詢鍵的最後一項。未登入時為 null，身分未知時為 unknown。 */
export type Account = string | null;
type Matches = (id: string) => boolean;

interface Entry {
  account: string;
  id: string;
  managing: boolean;
  leavingVisit: boolean;
  cancel: (error?: ApiError) => void;
}
const entries = new WeakMap<QueryClient, Set<Entry>>();

/** 進房及等待身分核對的寫入只登記作廢方式，不存密碼或畫面資料。 */
export function watchPartyEntry(
  client: QueryClient,
  account: string,
  id: string,
  cancel: Entry['cancel'],
  managing = false,
  leavingVisit = false,
) {
  const active = entries.get(client) ?? new Set<Entry>();
  const entry = { account, id, cancel, managing, leavingVisit };
  active.add(entry);
  entries.set(client, active);
  return () => {
    active.delete(entry);
  };
}

// 收起後必須清空詳情，僅留這次轉回大廳所需的範圍。null 代表已確認公開。
const locked = new WeakMap<QueryClient, { id: string; account: Account; guild: string | null }>();

function guildOf(room: Room | Party) {
  return room.scope === 'PUBLIC' ? null : (room.guild_id ?? undefined);
}

/** 不依賴身分即可顯示的完整詳情。列表摘要不能證明目前有權限。 */
export function freelyVisible(party: Party | Room | undefined) {
  return (
    party !== undefined &&
    isPublic(party) &&
    !party.requires_password &&
    'viewer' in party &&
    !Object.values(party.viewer).some(Boolean)
  );
}

export function canManageParty(party: Party) {
  return party.viewer.is_manager && party.status !== 'CLOSED';
}

/** 按鈕和待送操作都依同一份最新詳情判斷。 */
export function canLeaveVisit({ scope, status, viewer }: Party) {
  return (
    scope === 'PUBLIC' &&
    (status === 'RECRUITING' || status === 'ACTIVE') &&
    !viewer.is_member &&
    (viewer.is_visitor || viewer.has_pending_application)
  );
}

/** 只能用已知範圍排除無關的撤銷，不能據此授予進房或管理資格。 */
function knownGuild(client: QueryClient, account: string, id: string) {
  const detail = client.getQueryData<Party>([...partyKeys.detail(id), account]);
  if (detail) return guildOf(detail);
  const previous = locked.get(client);
  if (previous?.account === account && previous.id === id) return previous.guild;
  const rooms = client.getQueryData<Room[]>([...partyKeys.myRooms(), account]);
  const joined = rooms?.find((item) => item.id === id);
  if (joined) return guildOf(joined);
  const applications = client.getQueryData<OwnApplication[]>([
    ...partyKeys.myApplications(),
    account,
  ]);
  const applied = applications?.find((item) => item.party.id === id);
  if (applied) return guildOf(applied.party);
  // 大廳與公會的清單只用於保留當下的進房操作。閒置或房間頁首次讀取尚未回覆時一律核對。
  if (
    ![...(entries.get(client) ?? [])].some((entry) => entry.account === account && entry.id === id)
  )
    return;
  for (const [, list] of client.getQueriesData<InfiniteData<{ items: Room[] }>>({
    queryKey: partyKeys.lists(),
  })) {
    const room = list?.pages.flatMap(({ items }) => items).find((item) => item.id === id);
    if (room) return guildOf(room);
  }
}

interface Removal {
  queryKey: QueryKey;
  data?: unknown;
  /** 撤下後讓仍在使用的查詢重讀。 */
  reread?: boolean;
  /** 當成從未讀到過。只在換人時使用，失去資格時仍要分辨是不是看過這間房。 */
  forget?: boolean;
}
export type JoinedRoom = Room & {
  /** 已經失去隊聊，還沒重讀。 */
  revoked?: true;
};

/** 取消會還原查詢的舊狀態。整批取消完再撤下內容，最後才讓仍在使用的查詢重讀。 */
function clear(client: QueryClient, changes: Removal[]) {
  for (const { queryKey } of changes) void client.cancelQueries({ queryKey, exact: true });
  for (const { queryKey, data, forget } of changes) {
    const query = client.getQueryCache().find({ queryKey, exact: true });
    if (!query) continue;
    query.setState(
      data || !canRead(query)
        ? { data }
        : { data, status: 'pending', ...(forget && { dataUpdatedAt: 0 }), error: null },
    );
  }
  for (const { queryKey, reread } of changes) {
    if (reread)
      void client.invalidateQueries({
        queryKey,
        exact: true,
        refetchType: refetchType(),
        predicate: canRead,
      });
  }
}

/** 換人或登出後不沿用私人資料。身分未明時由各入口暫停顯示。 */
export function clearPreviousAccount(client: QueryClient, current: string | null) {
  if (demotions.get(client)?.account !== current) demotions.delete(client);
  if (locked.get(client)?.account !== current) locked.delete(client);
  for (const entry of entries.get(client) ?? []) if (entry.account !== current) entry.cancel();
  for (const { queryKey } of client.getQueryCache().findAll({ queryKey: partyKeys.all() })) {
    const owner = queryKey.at(-1);
    if (typeof owner !== 'string' || owner === current || queryKey.length < 3) continue;
    // 只保留任何人都讀得到、沒有本人資格的公開詳情。連這種房間也要取消舊讀取。
    const party =
      queryKey[1] === 'detail' ? client.getQueryData<Party | Room>(queryKey) : undefined;
    clear(client, [{ queryKey, data: freelyVisible(party) ? party : undefined, forget: true }]);
  }
}

/** 失去的資格，用來判斷一份詳情是否還顯示這項資格。沒有時已經是較新的結果，不再收起。 */
const held = {
  /** 看不到整間房。 */
  room: () => true,
  /** 單房的訂閱，成員、管理者與看房者才有。關房也會撤銷，不影響仍可查看的關閉紀錄。 */
  subscription: ({ status, viewer }: Party) =>
    status !== 'CLOSED' && (viewer.is_member || viewer.is_manager || viewer.is_visitor),
  /** 至少失去一項，還不知道是哪一項。 */
  rights: () => true,
  member: ({ viewer }: Party) => viewer.is_member,
  manage: canManageParty,
  visit: ({ viewer }: Party) => viewer.is_visitor,
  /** 房間關閉後沒有人保有原本的資格。 */
  open: ({ status }: Party) => status !== 'CLOSED',
  /** 隊聊不影響房間的內容。 */
  chat: () => false,
} satisfies Record<string, (party: Party) => boolean>;
export type Right = keyof typeof held;

interface Scope {
  /** 依內容比對。讀取中的回覆到達時也用它判斷。 */
  room: (room: Room | Party) => boolean;
  /** 只知道編號的操作與申請。 */
  id: Matches;
}

/** 已經知道編號的房間。 */
export function roomsOf(matches: Matches): Scope {
  return { room: ({ id }) => matches(id), id: matches };
}

/** 目前任何人都看得到的房間。 */
function isPublic({ scope, status }: Room | Party) {
  return scope === 'PUBLIC' && (status === 'RECRUITING' || status === 'ACTIVE');
}

/**
 * 從在隊清單撤下房間。marks 的房間保留項目，只撤下隊聊，由清單的使用者合併重讀得知最新的狀態。
 * 已經列為關閉的房間沒有隊聊，不受影響。
 */
function leaveRooms(
  client: QueryClient,
  account: Account,
  left: Scope['room'],
  marks: Scope['room'],
): Removal[] {
  const affected = (room: JoinedRoom) =>
    left(room) && !(marks(room) && (room.status === 'CLOSED' || room.revoked));
  outdateReads(client, partyKeys.myRooms(), account, affected);
  const queryKey = [...partyKeys.myRooms(), account];
  const current = client.getQueryData<JoinedRoom[]>(queryKey);
  if (!current?.some(affected)) return [];
  const data = current.flatMap((room): JoinedRoom[] => {
    if (!affected(room)) return [room];
    return marks(room) ? [{ ...room, revoked: true }] : [];
  });
  return [{ queryKey, data, reread: data.length < current.length }];
}

/** 參與紀錄沒有公會欄位，不知道是哪些房間時整份重讀。 */
function dropHistory(client: QueryClient, account: Account, lost?: Matches): Removal[] {
  const queryKey = [...partyKeys.myHistory(), account];
  const state = client.getQueryState<InfiniteData<{ items: Participation[] }>>(queryKey);
  const pages = state?.data?.pages;
  const affected = ({ party_id }: Participation) => !lost || lost(party_id);
  // 分頁依序讀取，前面的頁可能在失權前就已讀完，因此讀取中也整份重來。
  const reading = state !== undefined && state.fetchStatus !== 'idle';
  if (lost && !reading && !pages?.some(({ items }) => items.some(affected))) return [];
  outdateReads(client, partyKeys.myHistory(), account, () => true);
  const data = lost &&
    pages && {
      ...state.data,
      pages: pages.map((page) => ({
        ...page,
        items: page.items.filter((item) => !affected(item)),
      })),
    };
  return [{ queryKey, data, reread: true }];
}

/**
 * 失去資格時唯一的處理：收起內容、作廢較早的讀取、依期限重讀。先收起整間房，重讀後照後端的
 * 回覆顯示，不自行推斷還能看什麼。source 是回報拒絕的查詢，保留它的錯誤，不再送出同一個讀取。
 * 寫入會接著重讀，這時 reread 為 false。回傳是否撤下內容。
 */
export function loseRooms(
  client: QueryClient,
  account: Account,
  right: Right,
  scope: Scope,
  {
    source,
    error,
    reread = true,
    history = true,
  }: {
    source?: Query | undefined;
    error?: ApiError | undefined;
    reread?: boolean;
    history?: boolean;
  } = {},
) {
  const { id, room } = scope;
  const holds = held[right];
  const whole = right === 'room' || right === 'subscription';
  const changes: Removal[] = [];
  const cache = client.getQueryCache();
  outdateReads(client, partyKeys.details(), account, (party: Party) => room(party) && holds(party));
  // 詳情已經沒有這項資格時，失去的是先前的身分，例如申請後才收到原本看房身分的撤銷。只重讀確認。
  const settled = new Set<string>();
  for (const query of cache.findAll({ queryKey: partyKeys.details() })) {
    // 還沒有內容的讀取等回覆後才比對，不中斷可能仍有資格的進房。
    const party = query.state.data as Party | undefined;
    if (!party || query.queryKey.at(-1) !== account || !room(party)) continue;
    const hidden = holds(party);
    const guild = guildOf(party);
    if (hidden && guild !== undefined && (query === source || query.isActive()))
      locked.set(client, { id: party.id, account, guild });
    if (!hidden && query.getObserversCount()) settled.add(party.id);
    if (query !== source && (hidden || whole))
      changes.push({
        queryKey: query.queryKey,
        data: hidden ? undefined : party,
        reread: true,
      });
  }
  const lost: Matches = (other) => id(other) && !settled.has(other);
  if (right !== 'chat') {
    // 要求密碼時，進房操作由密碼視窗接手。
    const entering = whole && error?.code !== 'PARTY_PASSWORD_REQUIRED';
    for (const entry of entries.get(client) ?? []) {
      if (entry.account !== account || !id(entry.id)) continue;
      // 待審者可能已失去訂閱，仍能按離開房間。保留待審內容，撤銷時只作廢待送的離開。
      if (entry.leavingVisit && right === 'subscription') entry.cancel(error);
      else if ((entering || entry.managing) && !settled.has(entry.id)) entry.cancel(error);
    }
    for (const query of cache.findAll({ queryKey: [...partyKeys.all(), 'applications'] })) {
      const { queryKey: key, state } = query;
      if (
        query !== source &&
        (state.data !== undefined || state.fetchStatus !== 'idle') &&
        key.at(-1) === account &&
        (whole || key[3] === 'queue') &&
        lost(String(key[2]))
      )
        changes.push({ queryKey: key });
    }
  }
  if (whole || right === 'member' || right === 'open' || right === 'chat') {
    // 關房也會撤銷訂閱。公開房間的卡片沒有受限的內容，保留到重讀完成，再移到最近關閉。
    const marks: Scope['room'] = (item) =>
      right === 'open' ||
      right === 'chat' ||
      (right === 'subscription' && (item.status === 'CLOSED' || isPublic(item)));
    changes.push(...leaveRooms(client, account, room, marks));
  }
  if (whole) {
    const affected = ({ party }: OwnApplication) => room(party) && !settled.has(party.id);
    outdateReads(client, partyKeys.myApplications(), account, affected);
    const queryKey = [...partyKeys.myApplications(), account];
    const current = client.getQueryData<OwnApplication[]>(queryKey);
    if (current?.some(affected))
      changes.push({ queryKey, data: current.filter((item) => !affected(item)), reread: true });
    if (history) changes.push(...dropHistory(client, account, id));
  }
  source?.setState({ data: undefined, status: 'pending', error: null });
  clear(client, reread ? changes : changes.map((change) => ({ ...change, reread: false })));
  return changes.length > 0;
}

/** 公會的房間。所屬不明時依 unknown 判斷。 */
function roomsOfGuild(
  client: QueryClient,
  account: string,
  lost: Matches,
  unknown: boolean,
): Scope {
  const affected = (guild: string | null | undefined) =>
    guild === undefined ? unknown : guild !== null && lost(guild);
  return {
    room: (room) => affected(guildOf(room)),
    id: (id) => affected(knownGuild(client, account, id)),
  };
}

// 已經因降職收起過的公會。會籍清單不一定已載入，因此不從清單判斷。
const demotions = new WeakMap<QueryClient, { account: string; guilds: Set<string> }>();

/**
 * 本人不再是公會幹部。推播、幹部房撤銷、詳情與會籍清單會先後得知同一次降職，只在第一次收起
 * 本人管理的房間。重讀後仍可管理的房間由本人帶隊，不再受影響。
 */
export function loseGuildRole(client: QueryClient, account: string, guild: string) {
  const known = demotions.get(client);
  const guilds = known?.account === account ? known.guilds : new Set<string>();
  if (guilds.has(guild)) return;
  demotions.set(client, { account, guilds: guilds.add(guild) });
  loseRooms(
    client,
    account,
    'manage',
    roomsOfGuild(client, account, (id) => id === guild, true),
  );
}

/** 本人是公會幹部，之後再降職仍要收起。沒有指定公會時，可能漏收復職的通知，全部重新判斷。 */
export function regainGuildRole(client: QueryClient, account: string, guild?: string) {
  const known = demotions.get(client);
  if (known?.account !== account) return;
  if (guild === undefined) demotions.delete(client);
  else known.guilds.delete(guild);
}

/**
 * 會籍失效。cause 為 firstList 或 list 時，失去的公會是由完整清單推得，所屬不明的內容
 * 不當成已失去。清單和上次相同時為 list，沒有發現受影響的內容就不重讀。
 */
export function revokeGuildParties(
  client: QueryClient,
  account: string,
  lost: Matches,
  cause: 'membership' | 'firstList' | 'list' = 'membership',
) {
  const scope = roomsOfGuild(client, account, lost, cause === 'membership');
  const changed = loseRooms(client, account, 'room', scope, { history: false });
  const lists = client.getQueryCache().findAll({ queryKey: partyKeys.guilds() });
  clear(
    client,
    lists.filter(({ queryKey: key }) => key.at(-1) === account && lost(String(key[3]))),
  );
  if (cause !== 'list' || changed) clear(client, dropHistory(client, account));
}

/** 在隊清單確認的次數。用來判斷讀取詳情期間，清單是否已重新確認。 */
export function roomsVersion(client: QueryClient, account: Account) {
  return client.getQueryState([...partyKeys.myRooms(), account])?.dataUpdateCount ?? 0;
}

/** 詳情可能比推播、待審清單或在隊清單先確認降職、離隊或關房，一併撤下那些內容。 */
export function acceptParty(
  client: QueryClient,
  account: Account,
  party: Party,
  /** 開始讀取詳情時的 roomsVersion。 */
  version: number,
) {
  for (const entry of entries.get(client) ?? []) {
    if (entry.account !== account || entry.id !== party.id) continue;
    if ((entry.managing && !canManageParty(party)) || (entry.leavingVisit && !canLeaveVisit(party)))
      entry.cancel();
  }
  if (!canManageParty(party) || !party.requires_approval)
    clear(client, [{ queryKey: [...partyKeys.queue(party.id), account] }]);
  const closed = party.status === 'CLOSED';
  if (party.viewer.is_member && !closed) return;
  const changes = leaveRooms(
    client,
    account,
    ({ id }) => id === party.id,
    () => closed,
  );
  // 清單在詳情讀取期間重新確認過時，分不出先後，只重讀清單。
  if (!closed && roomsVersion(client, account) !== version)
    for (const change of changes) change.data = client.getQueryData(change.queryKey);
  clear(client, changes);
}

/** 取消申請成功後只移除該項，保留清單原有的讀取期限。 */
export function removeApplication(client: QueryClient, account: string, id: string) {
  const queryKey = [...partyKeys.myApplications(), account];
  const current = client.getQueryData<OwnApplication[]>(queryKey);
  if (current) clear(client, [{ queryKey, data: current.filter((item) => item.id !== id) }]);
}

/** 是否有明確的讀取拒絕。密碼失效另由房間頁接手。 */
export function denied(error: unknown): error is ApiError {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}
