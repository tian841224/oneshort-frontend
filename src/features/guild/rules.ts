import type { GuildMember, GuildRole } from './api';

const roleOrder = { LEADER: 0, OFFICER: 1, MEMBER: 2 };

/** 詳情已有完整管理名單，無須等到對應分頁。重複帳號採用名單資料，同職務保留原順序。 */
export function orderedMembers(officers: GuildMember[], members: GuildMember[], hasMore: boolean) {
  const rows = new Map(members.map((item) => [item.account_id, item]));
  const management = new Map<string, GuildMember>();
  for (const officer of officers) {
    const current = rows.get(officer.account_id) ?? (hasMore ? officer : undefined);
    if (current && canReview(current.role)) {
      management.set(current.account_id, current);
      rows.delete(current.account_id);
    }
  }
  return [...management.values(), ...rows.values()].sort(
    (a, b) => roleOrder[a.role] - roleOrder[b.role],
  );
}

export function isReviewReason(reason: string) {
  return !reason.includes('\0') && Array.from(reason).length <= 500;
}

export function canReview(role: GuildRole | null) {
  return role === 'LEADER' || role === 'OFFICER';
}

export function canEditAnnouncement(
  role: GuildRole | null,
  accountId: string,
  author: string | null,
) {
  return role === 'LEADER' || (role === 'OFFICER' && accountId === author);
}

export function announcementTitleIssue(title: string) {
  if (title.includes('\0')) return 'invalid';
  if (!title.trim()) return 'required';
  if (Array.from(title).length > 128) return 'length';
}

export function announcementBodyIssue(html: string, text: string) {
  if (html.includes('\0')) return 'invalid';
  if (Array.from(html).length > 20000) return 'length';
  const length = Array.from(text.trim()).length;
  if (length === 0) return 'required';
  if (length > 10000) return 'visible';
}

export function canManageRole(role: GuildRole | null, target: GuildRole | null, self: boolean) {
  return !self && role === 'LEADER' && (target === 'MEMBER' || target === 'OFFICER');
}

export function canKick(role: GuildRole | null, target: GuildRole | null, self: boolean) {
  return canManageRole(role, target, self) || (!self && role === 'OFFICER' && target === 'MEMBER');
}

export function isGuildName(name: string) {
  return name.trim() !== '' && Array.from(name).length <= 64;
}

export function isDescription(description: string) {
  return Array.from(description.trim()).length <= 2000;
}

export function isGuildPassword(password: string, keepPassword: boolean) {
  return (keepPassword || password !== '') && Array.from(password).length <= 20;
}
