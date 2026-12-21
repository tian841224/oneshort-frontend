import '@fontsource/noto-sans-tc/400.css';
import '@fontsource/noto-sans-tc/700.css';
import '../src/shared/ui/global.css';
import './guest.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IdentityProvider, useMe, useRequestIdentity } from '../src/features/identity';
import { createQueryClient } from '../src/shared/api';
import { Button } from '../src/shared/ui/button';

const channelName = 'oneshort-guest-probe';

function GuestProbe() {
  const me = useMe();
  const request = useRequestIdentity();
  const [members, setMembers] = useState([
    { id: 1, name: '第一位成員' },
    { id: 2, name: '第二位成員' },
  ]);
  const [targetId, setTargetId] = useState<number>();
  const target = members.find((member) => member.id === targetId);
  useEffect(() => {
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = () => {
      setMembers([
        { id: 2, name: '第二位成員已改名' },
        { id: 1, name: '第一位成員' },
      ]);
    };
    return () => {
      channel.close();
    };
  }, []);
  return (
    <div className="grid gap-4 p-4">
      <h1>訪客身分測試</h1>
      <p>
        目前身分{' '}
        <output aria-label="目前身分">{me.data === null ? '未登入' : me.data?.account.kind}</output>
      </p>
      <p>
        目前角色 <output aria-label="目前角色">{me.data?.character?.name}</output>
      </p>
      <p>
        已接續的對象 <output aria-label="已接續的對象">{target?.name}</output>
      </p>
      <label>
        篩選條件
        <input className="bg-surface" />
      </label>
      <section aria-label="成員清單" className="guest-members">
        {Array.from({ length: 8 }, (_, i) => (
          <p key={'before-' + String(i)}>前段成員 {i + 1}</p>
        ))}
        {members.map(({ id, name }) => (
          <Button
            key={id}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              request(() => {
                setTargetId(id);
              });
            }}
          >
            選擇{name}
          </Button>
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <p key={'after-' + String(i)}>後段成員 {i + 1}</p>
        ))}
      </section>
      <Button
        variant="secondary"
        onClick={() => {
          const channel = new BroadcastChannel(channelName);
          channel.postMessage('update');
          channel.close();
        }}
      >
        更新測試名單
      </Button>
    </div>
  );
}

const app = document.getElementById('app');
if (app) {
  createRoot(app).render(
    <QueryClientProvider client={createQueryClient()}>
      <IdentityProvider>
        <GuestProbe />
      </IdentityProvider>
    </QueryClientProvider>,
  );
}
