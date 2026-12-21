import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { StrictMode, useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import { base, created, guest, otherAccount, otherCharacter, renamed, problem } from '../fixtures';
import { IdentityProvider, useMe, useRequestIdentity } from '../index';
import { useIdentityPrompt } from './identity-provider';

beforeEach(() => {
  server.use(
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
    ),
  );
});

function setup() {
  const client = createQueryClient();
  const resume = vi.fn();
  function Source() {
    const requireIdentity = useRequestIdentity();
    return (
      <button
        type="button"
        onClick={() => {
          requireIdentity(resume, 'guest');
        }}
      >
        私訊
      </button>
    );
  }
  function Page() {
    const [visible, setVisible] = useState(true);
    const me = useMe();
    const flow = useIdentityPrompt();
    return (
      <>
        {visible && <Source />}
        <button
          type="button"
          onClick={() => {
            setVisible(false);
          }}
        >
          離開
        </button>
        <output aria-label="身分">{me.data === null ? '未登入' : me.data?.account.kind}</output>
        <output aria-label="步驟">{flow.step}</output>
        <button
          type="button"
          onClick={() => {
            flow.beginGuest()?.(created);
          }}
        >
          完成
        </button>
      </>
    );
  }
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <IdentityProvider>
          <Page />
        </IdentityProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
  return resume;
}

it('來源卸載時取消待接續動作，隨後查到訪客只更新身分', async () => {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  const resume = setup();
  await screen.findByText('未登入');
  fireEvent.click(screen.getByText('私訊'));
  expect(screen.getByLabelText('步驟').textContent).toBe('guest');
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  fireEvent.click(screen.getByText('完成'));
  fireEvent.click(screen.getByText('離開'));
  expect(screen.getByLabelText('步驟').textContent).toBe('closed');
  await screen.findByText('GUEST');
  expect(resume).not.toHaveBeenCalled();
});

it('根層和功能共用身分，嚴格模式重掛載後一次變更只重讀一次', async () => {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  const resume = setup();
  await screen.findByText('未登入');
  const read = vi.fn(() => HttpResponse.json(guest));
  server.use(http.get(base + '/me', read));
  notifySessionChanged();
  await waitFor(() => {
    expect(screen.getByLabelText('身分').textContent).toBe('GUEST');
  });
  expect(read).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText('私訊'));
  expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
  expect(screen.getByLabelText('步驟').textContent).toBe('closed');
});

it.each([
  {
    label: '更換帳號',
    current: otherAccount,
    same: false,
  },
  {
    label: '切換角色',
    current: otherCharacter,
    same: false,
  },
  {
    label: '更新暱稱',
    current: renamed,
    same: true,
  },
])('身分變更已清空查詢，等待重讀時才點私訊（$label）', async ({ current, same }) => {
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  const resume = setup();
  await screen.findByText('GUEST');
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.use(
    http.get(base + '/me', async () => {
      await pending;
      return HttpResponse.json(current);
    }),
  );
  notifySessionChanged();
  await waitFor(() => {
    expect(screen.getByLabelText('身分').textContent).toBe('');
  });
  fireEvent.click(screen.getByText('私訊'));
  expect(screen.getByLabelText('步驟').textContent).toBe('checking');
  expect(resume).not.toHaveBeenCalled();
  finish();
  await screen.findByText('GUEST');
  if (same) {
    expect(resume).toHaveBeenCalledExactlyOnceWith(current);
    expect(screen.getByLabelText('步驟').textContent).toBe('closed');
  } else {
    expect(resume).not.toHaveBeenCalled();
    await screen.findByRole('dialog', { name: '身分已變更' });
  }
});

it.each([
  { latest: '既有對話暫時離線', expected: '可留言' },
  { latest: '已結束訪客身分', expected: '停止建立' },
])('建角返回後重讀原對象，$latest 時才決定後續動作', async ({ latest, expected }) => {
  let state = '線上';
  let finish!: () => void;
  const delayed = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const read = vi.fn(async (id: number) => {
    await delayed;
    return { id, state };
  });
  function Source() {
    const request = useRequestIdentity();
    const flow = useIdentityPrompt();
    const [id, setId] = useState<number>();
    const target = useQuery({
      queryKey: ['test', 'target', id],
      enabled: id !== undefined,
      queryFn: () => read(id ?? -1),
    });
    return (
      <>
        <button
          type="button"
          onClick={() => {
            request(() => {
              setId(2);
            }, 'guest');
          }}
        >
          私訊第二位成員
        </button>
        {flow.step === 'guest' && (
          <button
            type="button"
            onClick={() => {
              flow.beginGuest()?.(created);
            }}
          >
            完成建角
          </button>
        )}
        <output aria-label="私訊">
          {target.data && (target.data.state === '已結束訪客身分' ? '停止建立' : '可留言')}
        </output>
      </>
    );
  }
  const check = vi
    .fn<() => Response>()
    .mockImplementationOnce(() => problem(401, 'ACCESS_SESSION_REQUIRED'))
    .mockImplementation(() => HttpResponse.json(guest));
  server.use(http.get(base + '/me', check));
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <Source />
      </IdentityProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  fireEvent.click(screen.getByText('私訊第二位成員'));
  state = latest;
  fireEvent.click(await screen.findByText('完成建角'));
  expect(read).not.toHaveBeenCalled();
  await waitFor(() => {
    expect(read).toHaveBeenCalledExactlyOnceWith(2);
  });
  expect(check).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('私訊').textContent).toBe('');
  await act(async () => {
    finish();
    await delayed;
  });
  await waitFor(() => {
    expect(screen.getByLabelText('私訊').textContent).toBe(expected);
  });
});
