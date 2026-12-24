import { Button } from '../../../shared/ui/button';
import { ThemeSettings } from '../../../shared/ui/theme-settings';
import { notifySessionChanged } from '../../../shared/api';
import { identityCopy as copy, linkCopy, pinCopy } from '../copy';
import { CharacterMenu } from './character-menu';
import { useIdentityPrompt, useRequestIdentity } from './identity-provider';

export function IdentityEntry() {
  const {
    me,
    menuRequested,
    menuClosed,
    openMembership,
    openFirstCharacter,
    openLogin,
    rejectLink,
  } = useIdentityPrompt();
  const request = useRequestIdentity();
  if (me.isSuccess && me.data) {
    const accountName = me.data.account.account_name ?? undefined;
    return (
      <CharacterMenu
        // 換人時收合選單並放棄未完成的操作。切換自己的角色時維持展開，直接顯示結果。
        key={me.data.account.id + ':' + me.data.account.kind}
        me={me.data}
        requested={menuRequested}
        onClosed={menuClosed}
        onMembership={openMembership}
        onFirstCharacter={openFirstCharacter}
        onChangedPin={(confirmed) => {
          // 沒收到結果時也可能已被登出。重讀身分後，仍在登入狀態就只顯示說明。
          notifySessionChanged();
          openLogin({
            source: null,
            accountName,
            hint: confirmed ? pinCopy.changed : pinCopy.unconfirmed,
            ...(!confirmed && { notifyMember: true, title: pinCopy.unconfirmedTitle }),
          });
        }}
        onBanned={(notice) => {
          rejectLink(notice, linkCopy.unlinkFailedTitle);
        }}
      />
    );
  }
  return (
    <>
      <ThemeSettings />
      {me.isPending && me.fetchStatus === 'fetching' ? (
        <span aria-busy="true" className="block h-11 w-16 rounded-lg bg-surface">
          <span className="sr-only">{copy.reading}</span>
        </span>
      ) : (
        <Button
          aria-haspopup="dialog"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            request();
          }}
        >
          {me.isSuccess ? copy.login : copy.checking}
        </Button>
      )}
    </>
  );
}
