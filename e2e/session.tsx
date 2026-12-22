import { QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  api,
  createQueryClient,
  onSessionEvent,
  type SessionReason,
  withoutSessionEvents,
} from '../src/shared/api';

const accountName = crypto.randomUUID().slice(0, 8).toUpperCase();

function SessionProbe() {
  const [reason, setReason] = useState<SessionReason>();
  useEffect(() => onSessionEvent(setReason), []);
  const session = useMutation({
    mutationFn: async () => {
      const { data } = await api.POST('/dev/sessions', { body: { account_name: accountName } });
      if (!data) throw new Error('建立測試身分缺少回應內容');
      return data;
    },
  });
  const me = useQuery({
    queryKey: ['identity', 'me'],
    enabled: session.isSuccess,
    queryFn: async ({ signal }) => {
      const { data } = await api.GET('/me', { signal, middleware: [withoutSessionEvents] });
      if (!data) throw new Error('查詢目前身分缺少回應內容');
      return data;
    },
  });
  const login = session.data;
  const current = me.data;
  const sameAccount =
    login?.account.id &&
    login.account.id === current?.account.id &&
    current.account.account_name === accountName &&
    !('account_name' in login.account);
  const sameCharacter =
    login?.character?.id &&
    login.character.id === current?.character?.id &&
    typeof login.character.player_code === 'string' &&
    /^[A-Z0-9]{6,8}$/.test(login.character.player_code) &&
    login.character.player_code === current.character.player_code &&
    !('account_name' in current.character) &&
    !('account_name' in login.character) &&
    !('code' in current.character) &&
    !('code' in login.character);

  return (
    <>
      <h1>跨來源身分測試</h1>
      <button
        type="button"
        disabled={!session.isIdle}
        onClick={() => {
          session.mutate();
        }}
      >
        建立測試身分
      </button>
      <p>
        Session 事件：<output aria-label="Session 事件">{reason}</output>
      </p>
      {current && (
        <>
          <p>
            帳號比對：<output aria-label="帳號比對">{sameAccount ? '一致' : '不一致'}</output>
          </p>
          <p>
            帳號類型：<output aria-label="帳號類型">{current.account.kind}</output>
          </p>
          <p>
            角色比對：<output aria-label="角色比對">{sameCharacter ? '一致' : '不一致'}</output>
          </p>
        </>
      )}
    </>
  );
}

const app = document.getElementById('app');
if (app) {
  createRoot(app).render(
    <QueryClientProvider client={createQueryClient()}>
      <SessionProbe />
    </QueryClientProvider>,
  );
}
