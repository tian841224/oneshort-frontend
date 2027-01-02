import type { components, operations } from '../../contract/openapi.gen';
import { api, readStaticFile } from '../../shared/api';
import { guildIcons } from './icons';

type Schemas = components['schemas'];
export type GuildDetail = Schemas['GuildDetailResponse'];
export type GuildSummary = Schemas['GuildSummaryResponse'];
export type MyGuild = Schemas['GuildMyGuildItem'];
export type GuildRole = Schemas['GuildRole'];
export type JoinMode = Schemas['GuildJoinMode'];
export type GuildFilters = Pick<
  NonNullable<operations['guildListGuilds']['parameters']['query']>,
  'q' | 'join_mode'
>;
export type CreateGuild = Schemas['GuildCreateGuildRequest'];
export type UpdateGuild = Schemas['GuildUpdateGuildRequest'];
export type GuildMember = Schemas['GuildMemberResponse'];
export type PendingRequest = Schemas['GuildPendingRequestItem'];
export type GuildParty = Schemas['PartySummaryResponse'];
export type GuildSchedule = Schemas['PartyGuildScheduleItem'];
export type Announcement = Schemas['GuildAnnouncementResponse'];
export type AnnouncementChange =
  | { operation: 'create'; body: Schemas['GuildCreateAnnouncementRequest'] }
  | { operation: 'update'; announcementId: string; body: Schemas['GuildUpdateAnnouncementRequest'] }
  | { operation: 'delete'; announcementId: string };
export type GuildAction =
  | { kind: 'announcement'; change: AnnouncementChange }
  | { kind: 'join'; body: Schemas['GuildJoinGuildRequest'] }
  | { kind: 'review'; requestId: string; body: Schemas['GuildReviewJoinRequest'] }
  | { kind: 'role'; accountId: string; role: Exclude<GuildRole, 'LEADER'> }
  | { kind: 'kick' | 'transfer'; accountId: string }
  | { kind: 'leave' };

export async function readIcon(src: string) {
  if (!guildIcons.some((icon) => icon.src === src)) throw new Error('未知的公會圖示');
  const bytes = await readStaticFile(src);
  return btoa(String.fromCharCode(...bytes));
}

export async function getGuilds(
  filters: GuildFilters,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/guilds', {
    signal,
    params: { query: { ...filters, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('公會列表缺少回應內容');
  return data;
}

async function getMyGuildPage(cursor: string | null, signal: AbortSignal) {
  const { data } = await api.GET('/me/guilds', {
    signal,
    params: { query: { limit: 100, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('已加入的公會缺少回應內容');
  return data;
}

export async function getMyGuilds(signal: AbortSignal) {
  const items: MyGuild[] = [];
  let cursor: string | null = null;
  do {
    const page = await getMyGuildPage(cursor, signal);
    items.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor);
  return items;
}

export async function getGuild(guildId: string, signal: AbortSignal) {
  const { data } = await api.GET('/guilds/{guildId}', { signal, params: { path: { guildId } } });
  if (!data) throw new Error('公會首頁缺少回應內容');
  return data;
}

/** 本會招募中與進行中的隊伍，新建立的在前。一頁取契約允許的上限，減少有變動時的請求次數。 */
export async function getGuildParties(
  guildId: string,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/parties', {
    signal,
    params: { query: { guild_id: guildId, limit: 100, ...(cursor && { cursor }) } },
  });
  if (!data) throw new Error('公會隊伍缺少回應內容');
  return data;
}

/** 本人在這個公會的 BOSS 預約，由後端限定為臺灣時間今天到下週日，不分頁。 */
export async function getGuildCalendar(
  guildId: string,
  _cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/guilds/{guildId}/me/calendar', {
    signal,
    params: { path: { guildId } },
  });
  if (!data) throw new Error('公會行事曆缺少回應內容');
  return data;
}

function validAnnouncement(item: Announcement | undefined, guildId: string) {
  return (
    !!item?.id &&
    item.guild_id === guildId &&
    typeof item.title === 'string' &&
    typeof item.body_html === 'string' &&
    typeof item.pinned === 'boolean' &&
    (item.author_account_id === null || typeof item.author_account_id === 'string') &&
    Number.isFinite(Date.parse(item.created_at)) &&
    Number.isFinite(Date.parse(item.updated_at))
  );
}

export async function getAnnouncements(guildId: string, signal: AbortSignal) {
  const { data } = await api.GET('/guilds/{guildId}/announcements', {
    signal,
    params: { path: { guildId } },
  });
  if (
    !Array.isArray(data?.items) ||
    !data.items.every((item) => validAnnouncement(item, guildId))
  ) {
    throw new Error('公會公告回應不完整');
  }
  return data.items;
}

const detailFields = [
  'capacity',
  'created_at',
  'created_by',
  'description_html',
  'icon_version',
  'id',
  'join_mode',
  'member_count',
  'min_level',
  'my_role',
  'name',
  'officers',
  'updated_at',
] as const satisfies readonly (keyof GuildDetail)[];
const officerFields = [
  'account_id',
  'display_name',
  'joined_at',
  'player_code',
  'role',
] as const satisfies readonly (keyof Schemas['GuildMemberResponse'])[];

function completeOfficer(member: Schemas['GuildMemberResponse'] | null) {
  return !!member?.account_id && officerFields.every((key) => Object.hasOwn(member, key));
}

function writeResult(data: GuildDetail | undefined, guildId?: string) {
  if (
    !data?.id ||
    (guildId !== undefined && data.id !== guildId) ||
    !detailFields.every((key) => Object.hasOwn(data, key)) ||
    !Array.isArray(data.officers) ||
    !data.officers.every(completeOfficer)
  ) {
    throw new Error('公會寫入回應不完整');
  }
  return data;
}

export async function createGuild({ body, key }: { body: CreateGuild; key: string }) {
  const { data } = await api.POST('/guilds', {
    body,
    params: { header: { 'Idempotency-Key': key } },
  });
  return writeResult(data);
}

function writeParams(guildId: string, key: string) {
  return { path: { guildId }, header: { 'Idempotency-Key': key } };
}

export async function createAnnouncement(
  guildId: string,
  body: Schemas['GuildCreateAnnouncementRequest'],
  key: string,
) {
  const { data } = await api.POST('/guilds/{guildId}/announcements', {
    body,
    params: writeParams(guildId, key),
  });
  if (!validAnnouncement(data, guildId)) throw new Error('新增公告回應不完整');
}

export async function updateAnnouncement(
  guildId: string,
  announcementId: string,
  body: Schemas['GuildUpdateAnnouncementRequest'],
  key: string,
) {
  const { data } = await api.PATCH('/guilds/{guildId}/announcements/{announcementId}', {
    body,
    params: { ...writeParams(guildId, key), path: { guildId, announcementId } },
  });
  if (data?.id !== announcementId || !validAnnouncement(data, guildId))
    throw new Error('修改公告回應不完整');
}

export async function deleteAnnouncement(guildId: string, announcementId: string, key: string) {
  const { response } = await api.DELETE('/guilds/{guildId}/announcements/{announcementId}', {
    params: { ...writeParams(guildId, key), path: { guildId, announcementId } },
  });
  if (response.status !== 204) throw new Error('刪除公告回應不完整');
}

export async function updateGuild(guildId: string, body: UpdateGuild, key: string) {
  const { data } = await api.PATCH('/guilds/{guildId}', {
    body,
    params: writeParams(guildId, key),
  });
  return writeResult(data, guildId);
}

export async function disbandGuild(guildId: string, key: string) {
  await api.DELETE('/guilds/{guildId}', { params: writeParams(guildId, key) });
}

export async function getMembers(guildId: string, cursor: string | undefined, signal: AbortSignal) {
  const { data } = await api.GET('/guilds/{guildId}/members', {
    signal,
    params: { path: { guildId }, query: cursor ? { cursor } : {} },
  });
  if (!data) throw new Error('公會成員名單缺少回應內容');
  return data;
}

export async function getJoinRequests(
  guildId: string,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const { data } = await api.GET('/guilds/{guildId}/join-requests', {
    signal,
    params: { path: { guildId }, query: cursor ? { cursor } : {} },
  });
  if (!data) throw new Error('入會申請缺少回應內容');
  return data;
}

export async function joinGuild(
  guildId: string,
  body: Schemas['GuildJoinGuildRequest'],
  key: string,
) {
  const { data } = await api.POST('/guilds/{guildId}/join-requests', {
    body,
    params: writeParams(guildId, key),
  });
  if (data?.status !== 'PENDING' && data?.status !== 'JOINED') throw new Error('入會結果不明');
  return data.status;
}

export async function reviewJoinRequest(
  guildId: string,
  requestId: string,
  body: Schemas['GuildReviewJoinRequest'],
  key: string,
) {
  await api.PATCH('/guilds/{guildId}/join-requests/{requestId}', {
    params: { ...writeParams(guildId, key), path: { guildId, requestId } },
    body,
  });
}

export async function changeGuildRole(
  guildId: string,
  accountId: string,
  role: Exclude<GuildRole, 'LEADER'>,
  key: string,
) {
  await api.PATCH('/guilds/{guildId}/members/{accountId}', {
    params: { ...writeParams(guildId, key), path: { guildId, accountId } },
    body: { role },
  });
}

export async function kickGuildMember(guildId: string, accountId: string, key: string) {
  await api.DELETE('/guilds/{guildId}/members/{accountId}', {
    params: { ...writeParams(guildId, key), path: { guildId, accountId } },
  });
}

export async function transferGuild(guildId: string, accountId: string, key: string) {
  await api.POST('/guilds/{guildId}/leadership-transfers', {
    params: writeParams(guildId, key),
    body: { account_id: accountId },
  });
}

export async function leaveGuild(guildId: string, key: string) {
  await api.DELETE('/guilds/{guildId}/members/me', { params: writeParams(guildId, key) });
}
