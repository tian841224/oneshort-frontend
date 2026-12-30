import { Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { announcementCopy as copy } from '../announcement-copy';
import type { Announcement, GuildDetail } from '../api';
import { guildCopy } from '../copy';
import { formCopy } from '../form-copy';
import {
  useAnnouncementActions,
  type AnnouncementActions,
} from '../hooks/use-announcement-actions';
import { useGuildAnnouncements } from '../queries';
import { canEditAnnouncement } from '../rules';
import { AnnouncementList } from './announcement-list';
import { sectionStyle } from './guild-card';

const Editor = lazy(() => import('./announcement-editor'));

export function GuildAnnouncements({
  guild,
  account,
  suspended,
  blocked,
}: {
  guild: GuildDetail;
  account: string;
  suspended: boolean;
  blocked: boolean;
}) {
  const query = useGuildAnnouncements(guild.id, suspended ? undefined : account);
  const actions = useAnnouncementActions(guild, account, query, suspended || blocked);
  const { choice, manager } = actions;
  const editing = choice?.kind === 'create' || choice?.kind === 'edit';
  const readable = !suspended && query.isSuccess && query.isFetchedAfterMount;
  return (
    <>
      {!suspended && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 lg:mb-4">
            <h3 className={sectionStyle}>{guildCopy.announcements}</h3>
            {manager && readable && (
              <Button
                aria-haspopup="dialog"
                className="px-3 lg:px-4"
                disabled={actions.disabled}
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  actions.select({ kind: 'create' });
                }}
              >
                <Plus aria-hidden="true" />
                {copy.create}
              </Button>
            )}
          </div>
          {!choice && actions.error && (
            <p role="alert" className="mb-3 text-md text-danger">
              {actions.error}
            </p>
          )}
          <AnnouncementList
            query={query}
            actions={(item) =>
              manager && (
                <Controls
                  item={item}
                  actions={actions}
                  editable={canEditAnnouncement(guild.my_role, account, item.author_account_id)}
                />
              )
            }
          />
        </>
      )}
      {editing && (
        <Suspense fallback={<p role="status">{copy.loadingEditor}</p>}>
          <Editor
            actions={actions}
            item={choice.kind === 'edit' ? choice.item : undefined}
            visible={readable}
          />
        </Suspense>
      )}
      {readable &&
        choice &&
        (choice.kind === 'delete' || (choice.kind === 'pin' && !!actions.error)) && (
          <FormDialog
            title={
              choice.kind === 'delete'
                ? copy.deleteTitle
                : choice.item.pinned
                  ? copy.unpin
                  : copy.pin
            }
            submit={
              actions.verify
                ? formCopy.verify
                : choice.kind === 'delete'
                  ? copy.deleteTitle
                  : commonCopy.retry
            }
            sending={formCopy.sending}
            cancel={actions.verify ? formCopy.close : formCopy.cancel}
            destructive={choice.kind === 'delete'}
            ready={actions.ready}
            pending={actions.pending}
            seconds={actions.seconds}
            error={actions.error}
            onCancel={actions.close}
            onSubmit={() => {
              actions.submit(
                choice.kind === 'delete'
                  ? { operation: 'delete', announcementId: choice.item.id }
                  : {
                      operation: 'update',
                      announcementId: choice.item.id,
                      body: { pinned: !choice.item.pinned },
                    },
              );
            }}
          >
            {choice.kind === 'delete' ? (
              <>
                <p className="text-md leading-6">{copy.confirm(choice.item.title)}</p>
                <p className="text-md text-danger">{copy.warning}</p>
              </>
            ) : (
              <bdi>{choice.item.title}</bdi>
            )}
          </FormDialog>
        )}
    </>
  );
}

function Controls({
  item,
  actions,
  editable,
}: {
  item: Announcement;
  actions: AnnouncementActions;
  editable: boolean;
}) {
  const pinning =
    actions.pending && actions.choice?.kind === 'pin' && actions.choice.item.id === item.id;
  const PinIcon = item.pinned ? PinOff : Pin;
  function action(kind: 'pin' | 'edit' | 'delete') {
    return (event: React.MouseEvent<HTMLButtonElement>) => {
      event.currentTarget.focus({ preventScroll: true });
      actions.select({ kind, item });
    };
  }
  const style =
    'gap-1.5 px-2.5 max-[380px]:grow max-[380px]:gap-1 max-[380px]:px-1.5 max-[380px]:[&_svg]:size-4';
  return (
    <div className="mx-3.5 flex flex-wrap justify-end gap-2 border-t border-divider py-2.5">
      <Button
        className={style}
        variant="secondary"
        disabled={actions.disabled}
        onClick={action('pin')}
      >
        <PinIcon aria-hidden="true" />
        {pinning ? formCopy.sending : item.pinned ? copy.unpin : copy.pin}
      </Button>
      {editable && (
        <Button
          className={style}
          variant="secondary"
          disabled={actions.disabled}
          aria-haspopup="dialog"
          onClick={action('edit')}
        >
          <Pencil aria-hidden="true" />
          {copy.edit}
        </Button>
      )}
      <Button
        className={style + ' enabled:text-danger'}
        variant="secondary"
        disabled={actions.disabled}
        aria-haspopup="dialog"
        onClick={action('delete')}
      >
        <Trash2 aria-hidden="true" />
        {copy.remove}
      </Button>
    </div>
  );
}
