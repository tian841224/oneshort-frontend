import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, errorMessage, keepsIdempotencyKey } from '../../../shared/api';
import { useOnline } from '../../../shared/ui/connectivity';
import type { GuildAction, GuildDetail, GuildMember, PendingRequest } from '../api';
import { formCopy } from '../form-copy';
import {
  useGuildLimits,
  useGuildOperation,
  type useGuildMembers,
  type useJoinRequests,
} from '../queries';
import { canKick, canManageRole, canReview, isReviewReason } from '../rules';

export type MemberChoice =
  | { kind: 'accept' | 'reject'; target: PendingRequest }
  | { kind: 'role' | 'kick' | 'transfer'; target: GuildMember }
  | { kind: 'leave' };

export interface GuildMembersProps {
  guild: GuildDetail;
  accountId: string;
  onLeaving?: (pending: boolean) => void;
  onLeft: (checking: boolean) => void;
  disabled?: boolean;
  suspended?: boolean;
}

function toAction(choice: MemberChoice, reason: string): GuildAction {
  switch (choice.kind) {
    case 'leave':
      return { kind: 'leave' };
    case 'kick':
    case 'transfer':
      return { kind: choice.kind, accountId: choice.target.account_id };
    case 'role':
      return {
        kind: 'role',
        accountId: choice.target.account_id,
        role: choice.target.role === 'OFFICER' ? 'MEMBER' : 'OFFICER',
      };
    case 'accept':
      return { kind: 'review', requestId: choice.target.id, body: { action: 'accept' } };
    case 'reject':
      return {
        kind: 'review',
        requestId: choice.target.id,
        body: { action: 'reject', ...(reason && { reason }) },
      };
  }
}

export function useMemberActions(
  { guild, accountId, onLeaving, onLeft, disabled, suspended }: GuildMembersProps,
  members: ReturnType<typeof useGuildMembers>,
  requests: ReturnType<typeof useJoinRequests> | undefined,
) {
  const online = useOnline();
  const seconds = useGuildLimits();
  const operate = useGuildOperation(guild.id, suspended ? null : accountId, onLeft);
  const [choice, choose] = useState<MemberChoice>();
  const [failure, setFailure] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [verify, setVerify] = useState(false);
  const sending = useRef(false);
  const role = guild.my_role;

  function targetStatus(item: MemberChoice) {
    if (item.kind === 'leave') return role ? 'current' : 'changed';
    const target = item.target;
    if ('id' in target) {
      if (!canReview(role)) return 'changed';
      const row = requests?.data?.find((row) => row.id === target.id);
      if (!row) return 'missing';
      return row.account_id === target.account_id ? 'current' : 'changed';
    }
    const self = target.account_id === accountId;
    const allowed =
      item.kind === 'kick'
        ? canKick(role, target.role, self)
        : canManageRole(role, target.role, self);
    if (!allowed) return 'changed';
    const row = members.data?.find((row) => row.account_id === target.account_id);
    if (!row) return 'missing';
    return row.role === target.role && row.joined_at === target.joined_at ? 'current' : 'changed';
  }
  function ready(item: MemberChoice) {
    if (suspended || disabled || !online || seconds || targetStatus(item) !== 'current')
      return false;
    if (item.kind === 'leave') return true;
    const query = 'id' in item.target ? requests : members;
    return (
      !!query &&
      query.isFetchedAfterMount &&
      query.fetchStatus === 'idle' &&
      (!query.isError || query.nextPageFailed)
    );
  }

  const canSend = useRef(ready);
  useLayoutEffect(() => {
    canSend.current = ready;
    return () => {
      canSend.current = () => false;
    };
  });
  function reset() {
    choose(undefined);
    setFailure(undefined);
    setVerify(false);
  }
  const targetList =
    choice && choice.kind !== 'leave' ? ('id' in choice.target ? requests : members) : undefined;
  const unread =
    !!suspended ||
    (!!targetList &&
      (!targetList.isFetchedAfterMount ||
        !targetList.data ||
        (targetList.isError && !targetList.nextPageFailed)));
  const status = choice && !unread ? targetStatus(choice) : undefined;
  const needMore = status === 'missing' && !!targetList?.hasNextPage;
  const checking = unread || needMore;
  if (choice && !checking && status !== 'current') choose(undefined);

  // 復原時清單會從第一頁重讀。只補讀到目標所在頁，和捲動共用請求，分頁失敗由使用者重試。
  useEffect(() => {
    if (needMore && online && !disabled && !targetList.isError && targetList.fetchStatus === 'idle')
      void targetList.fetchNextPage({ cancelRefetch: false });
  }, [needMore, online, disabled, targetList]);

  async function send(item: MemberChoice, reason = '') {
    if (sending.current || !ready(item) || !isReviewReason(reason)) return;
    const action = toAction(item, reason);
    sending.current = true;
    setPending(true);
    try {
      const intent = JSON.stringify([
        action,
        'target' in item && 'joined_at' in item.target && item.target.joined_at,
      ]);
      if (item.kind === 'leave') onLeaving?.(true);
      await operate(action, intent, () => canSend.current(item));
      reset();
    } catch (error) {
      if (item.kind === 'leave') onLeaving?.(false);
      if (
        error instanceof ApiError &&
        (error.code === 'ACCESS_SESSION_REQUIRED' || error.code === 'ACCESS_MEMBER_REQUIRED')
      ) {
        reset();
        return;
      }
      const status = error instanceof ApiError ? error.status : undefined;
      if (status !== 0 && status !== 429) setVerify(status !== 401 && keepsIdempotencyKey(error));
      setFailure(error);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }
  function select(item: MemberChoice) {
    if (sending.current || choice || !ready(item)) return;
    setFailure(undefined);
    setVerify(false);
    choose(item);
    if (item.kind === 'accept' || item.kind === 'role') void send(item);
  }
  const direct = choice?.kind === 'accept' || choice?.kind === 'role';
  const field =
    choice?.kind === 'reject' && failure instanceof ApiError
      ? failure.errors.find(({ field }) => field === 'reason')
      : undefined;
  return {
    pending,
    locked: !!disabled || pending || verify,
    seconds,
    verify,
    select,
    disabled: (item: MemberChoice) => pending || checking || !ready(item),
    processing: (target: GuildMember | PendingRequest) =>
      pending && direct && choice.target === target && !failure,
    dialog: choice && (!direct || !!failure) ? choice : undefined,
    checking,
    ready: !!choice && ready(choice),
    fieldError: field ? (field.message?.trim() ? field.message : errorMessage(failure)) : undefined,
    notice:
      !choice && failure instanceof ApiError && failure.status === 404
        ? errorMessage(failure)
        : undefined,
    error: failure && !field ? (verify ? formCopy.unknown : errorMessage(failure)) : undefined,
    submit: (reason: string) => {
      if (choice) void send(choice, reason);
    },
    cancel: reset,
    clearField: () => {
      if (field) setFailure(undefined);
    },
  };
}
