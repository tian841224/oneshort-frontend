import { createFileRoute, useMatch, useRouter } from '@tanstack/react-router';
import { MyParties, useBackToLobby, useEnterParty } from '../features/party';

/** 三個分頁共用同一個畫面，切換時不重新掛載，焦點與填到一半的內容才會保留。 */
export const Route = createFileRoute('/_mine')({ component: MyPartiesPage });

function MyPartiesPage() {
  const router = useRouter();
  const enterParty = useEnterParty();
  const history = useMatch({
    from: '/_mine/me/parties',
    shouldThrow: false,
    select: ({ search }) => search.view === 'history',
  });
  return (
    <>
      <h1 className="sr-only">OneShort</h1>
      <MyParties
        view={history === undefined ? 'applications' : history ? 'history' : 'rooms'}
        onView={(view) =>
          void (view === 'applications'
            ? router.navigate({ to: '/me/applications' })
            : router.navigate({
                to: '/me/parties',
                search: view === 'history' ? { view } : {},
              }))
        }
        onBack={useBackToLobby()}
        onEnter={(partyId) => {
          // 等待結果期間可能已經離開，以完成當下的位置為準。
          if (router.state.location.pathname.startsWith('/me/')) enterParty(partyId);
        }}
      />
    </>
  );
}
