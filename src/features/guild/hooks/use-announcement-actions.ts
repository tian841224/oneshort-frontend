import { useRef, useState } from 'react';
import { ApiError, errorMessage, keepsIdempotencyKey } from '../../../shared/api';
import { sameGuildHtml } from '../../../shared/text';
import { useOnline } from '../../../shared/ui/connectivity';
import { announcementCopy as copy } from '../announcement-copy';
import type { Announcement, AnnouncementChange, GuildDetail } from '../api';
import { formCopy } from '../form-copy';
import { useGuildLimits, useGuildOperation, type useGuildAnnouncements } from '../queries';
import { canEditAnnouncement, canReview } from '../rules';

type Choice = { kind: 'create' } | { kind: 'edit' | 'pin' | 'delete'; item: Announcement };

function stillCurrent(choice: Choice, items: Announcement[], verify?: AnnouncementChange) {
  if (choice.kind === 'create') return true;
  const original = choice.item;
  const latest = items.find((item) => item.id === original.id);
  if (!latest) return verify?.operation === 'delete';
  if (
    latest.author_account_id !== original.author_account_id ||
    latest.created_at !== original.created_at
  )
    return false;
  function matches(expected: Announcement) {
    return (
      latest?.title === expected.title &&
      sameGuildHtml(latest.body_html, expected.body_html) &&
      latest.pinned === expected.pinned
    );
  }
  if (latest.updated_at === original.updated_at && matches(original)) return true;
  return verify?.operation === 'update' && matches({ ...original, ...verify.body });
}

export function useAnnouncementActions(
  guild: GuildDetail,
  account: string,
  query: ReturnType<typeof useGuildAnnouncements>,
  blocked: boolean,
) {
  const online = useOnline();
  const seconds = useGuildLimits();
  const operate = useGuildOperation(guild.id, account);
  const [choice, setChoice] = useState<Choice>();
  const [failure, setFailure] = useState<unknown>();
  const [verify, setVerify] = useState<AnnouncementChange>();
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const manager = canReview(guild.my_role);
  const readable = query.isFetchedAfterMount && query.isSuccess;
  const available = manager && !blocked && online && readable && query.fetchStatus === 'idle';
  const changed = choice && readable && !stillCurrent(choice, query.data, verify);

  function ready(selected: Choice) {
    if (!available || seconds || !stillCurrent(selected, query.data, verify)) return false;
    return (
      selected.kind !== 'edit' ||
      canEditAnnouncement(guild.my_role, account, selected.item.author_account_id)
    );
  }

  function close() {
    setChoice(undefined);
    setFailure(undefined);
    setVerify(undefined);
  }

  async function send(selected: Choice, change: AnnouncementChange) {
    if (sending.current || !ready(selected)) return;
    sending.current = true;
    setPending(true);
    const request = verify ?? change;
    const current = () =>
      navigator.onLine &&
      query.current(guild.my_role, (items) => stillCurrent(selected, items, verify));
    try {
      // 漏收推播時仍須核對公告。結果不明時只能用同一把鍵查證原寫入。
      if (!verify && selected.kind !== 'create') {
        if (!(await query.reread()) || !current())
          throw new ApiError({ status: 0, detail: copy.changed });
      }
      await operate({ kind: 'announcement', change: request }, JSON.stringify(request), current);
      close();
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        close();
      } else if (!(error instanceof ApiError) || (error.status !== 0 && error.status !== 429)) {
        setVerify(keepsIdempotencyKey(error) ? request : undefined);
      }
      setFailure(error);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  function select(selected: Choice) {
    if (choice || sending.current || !ready(selected)) return;
    setFailure(undefined);
    setChoice(selected);
    if (selected.kind === 'pin') {
      void send(selected, {
        operation: 'update',
        announcementId: selected.item.id,
        body: { pinned: !selected.item.pinned },
      });
    }
  }

  const errors = failure instanceof ApiError ? failure.errors : [];
  function fieldError(field: string) {
    const found = errors.find((error) => error.field === field);
    if (!found) return;
    const message = found.message?.trim();
    return message?.length ? message : errorMessage(failure);
  }
  const error = changed
    ? copy.changed
    : verify
      ? formCopy.unknown
      : failure instanceof ApiError && failure.code === 'GUILD_ANNOUNCEMENT_NOT_FOUND'
        ? copy.missing
        : failure && !fieldError('title') && !fieldError('body_html')
          ? errorMessage(failure)
          : undefined;

  return {
    choice,
    select,
    close,
    manager,
    seconds,
    pending,
    locked: blocked || pending || !!verify,
    verify,
    error,
    fieldError,
    disabled: !available || !!choice || !!seconds,
    ready: !!choice && ready(choice),
    submit: (change: AnnouncementChange) => {
      if (choice) void send(choice, change);
    },
    clearError: () => {
      setFailure(undefined);
    },
  };
}

export type AnnouncementActions = ReturnType<typeof useAnnouncementActions>;
