import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import {
  base,
  created,
  guest,
  otherAccount,
  otherCharacter,
  member,
  problem,
  profile,
} from '../fixtures';
import { IdentityProvider, useRequestIdentity } from '../index';

it.each([
  {
    label: '另一位會員，建立回網路錯誤',
    current: member,
    response: () => HttpResponse.error(),
    same: false,
  },
  {
    label: '其他訪客，建立回 503',
    current: otherAccount,
    response: () => new HttpResponse(null, { status: 503 }),
    same: false,
  },
  {
    label: '其他訪客，建立成功但身分不同',
    current: otherCharacter,
    response: () => HttpResponse.json(created, { status: 201 }),
    same: false,
  },
  {
    label: '先後兩名訪客，第二名才與建立回應相符',
    current: otherAccount,
    again: true,
    response: () => HttpResponse.json(created, { status: 201 }),
    same: false,
  },
  {
    label: '同一筆建角的標頭先到，本文稍後成功',
    current: guest,
    response: () => HttpResponse.json(created, { status: 201 }),
    same: true,
  },
])(
  '建立期間先讀到身分（$label），只有確認相同訪客才接續',
  async ({ current, response, same, again }) => {
    let finish!: () => void;
    const waiting = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const post = vi.fn(async () => {
      await waiting;
      return response();
    });
    server.use(http.post(base + '/guest-sessions', post));
    const { client, resume } = await open();
    await submitGuest();
    await waitFor(() => {
      expect(post).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me', () => HttpResponse.json(current)));
    notifySessionChanged();
    await waitFor(() => {
      expect(client.getQueryData(['identity', 'me'])).toEqual(current);
    });
    expect(resume).not.toHaveBeenCalled();
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    if (again) {
      notifySessionChanged();
      await waitFor(() => {
        expect(client.getQueryData(['identity', 'me'])).toEqual(guest);
      });
      expect(resume).not.toHaveBeenCalled();
    }
    await act(async () => {
      finish();
      await waiting;
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    if (same) {
      await waitFor(() => {
        expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
      });
      expect(screen.queryByRole('dialog')).toBeNull();
    } else {
      await screen.findByRole('dialog', { name: '身分已變更' });
      server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
      notifySessionChanged();
      await waitFor(() => {
        expect(client.getQueryData(['identity', 'me'])).toBeNull();
      });
      expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
      expect(resume).not.toHaveBeenCalled();
    }
  },
);

function setup() {
  const client = createQueryClient();
  const resume = vi.fn();
  const jobs = vi.fn(() =>
    HttpResponse.json({ items: [{ id: 0, name: '初心者' }], next_cursor: null }),
  );
  server.use(http.get(base + '/catalog/job-classes', jobs));
  function Source() {
    const request = useRequestIdentity();
    return (
      <>
        <button
          type="button"
          onClick={() => {
            request(resume);
          }}
        >
          申請加入
        </button>
        <button
          type="button"
          onClick={() => {
            request(resume, 'guest');
          }}
        >
          私訊
        </button>
      </>
    );
  }
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <Source />
      </IdentityProvider>
    </QueryClientProvider>,
  );
  return { resume, jobs, client };
}

async function submitGuest() {
  fireEvent.click(screen.getByRole('button', { name: /訪客登入/ }));
  await screen.findByRole('option', { name: '初心者' });
  fill();
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '建立角色' });
  await waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  fireEvent.click(submit);
  return submit;
}

function fill() {
  fireEvent.change(screen.getByLabelText('角色名稱'), { target: { value: profile.name } });
  fireEvent.change(screen.getByLabelText('職業'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('等級'), { target: { value: '1' } });
}

it('訪客建角只填名稱、職業與等級，成功後確認身分才接續原操作', async () => {
  let sent: unknown;
  const post = vi.fn(async ({ request }: { request: Request }) => {
    sent = await request.json();
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    return HttpResponse.json(created, { status: 201 });
  });
  server.use(http.post(base + '/guest-sessions', post));
  const { trigger, resume, jobs } = await open();
  const panel = screen.getByRole('dialog', { name: '快速登入' });
  fireEvent.click(screen.getByRole('button', { name: /訪客登入/ }));
  expect(screen.getByRole('dialog', { name: '建立角色' })).toBe(panel);
  await screen.findByRole('option', { name: '初心者' });
  expect(jobs).toHaveBeenCalledOnce();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '建立角色' }));
  expect(screen.queryByLabelText(/代碼|PIN/)).toBeNull();
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '建立角色' });
  expect(submit.disabled).toBe(true);
  const name = screen.getByLabelText('角色名稱');
  fireEvent.change(name, { target: { value: '  ' } });
  const hint = await screen.findByText(/不能只有空白/);
  expect(name.getAttribute('aria-invalid')).toBe('true');
  expect(name.getAttribute('aria-describedby')).toBe(hint.id);
  fill();
  await waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  fireEvent.click(submit);
  await waitFor(() => {
    expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sent).toEqual(profile);
  expect(post).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(trigger);
});

it('建角回報已登入，等待重讀時取消再發起的操作也不會交給新帳號', async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const { client, resume, trigger } = await open();
  const post = vi.fn(() => problem(409, 'IDENTITY_ALREADY_AUTHENTICATED'));
  server.use(
    http.post(base + '/guest-sessions', post),
    http.get(base + '/me', async () => {
      await pending;
      return HttpResponse.json(member);
    }),
  );
  const submit = await submitGuest();
  await waitFor(() => {
    expect(post).toHaveBeenCalledOnce();
    expect(client.getQueryState(['identity', 'me'])).toMatchObject({
      data: undefined,
      fetchStatus: 'fetching',
    });
    expect(submit.disabled).toBe(true);
  });
  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  fireEvent.click(trigger);
  expect(resume).not.toHaveBeenCalled();
  finish();
  await waitFor(() => {
    expect(client.getQueryData(['identity', 'me'])).toEqual(member);
  });
  expect(resume).not.toHaveBeenCalled();
  await screen.findByRole('dialog', { name: '身分已變更' });
  expect(post).toHaveBeenCalledOnce();
});

it('建角遇到 503 會保留輸入，手動重送成功後只接續一次', async () => {
  const post = vi
    .fn<() => Response>()
    .mockReturnValueOnce(new HttpResponse(null, { status: 503 }))
    .mockImplementation(() => {
      server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
      return HttpResponse.json(created, { status: 201 });
    });
  server.use(http.post(base + '/guest-sessions', post));
  const { resume } = await open();
  const submit = await submitGuest();
  await screen.findByText(/伺服器暫時無法處理/);
  expect(post).toHaveBeenCalledOnce();
  expect(resume).not.toHaveBeenCalled();
  expect(screen.getByLabelText<HTMLInputElement>('角色名稱').value).toBe(profile.name);
  expect(screen.getByLabelText<HTMLSelectElement>('職業').value).toBe('0');
  expect(screen.getByLabelText<HTMLInputElement>('等級').value).toBe('1');
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);
  await waitFor(() => {
    expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
  });
  expect(post).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('私訊直接建角，無職業時可重試，原生取消會保留來源而不接續', async () => {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  const { resume, client } = setup();
  server.use(
    http.get(
      base + '/catalog/job-classes',
      () => HttpResponse.json({ items: [], next_cursor: null }),
      { once: true },
    ),
  );
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  const trigger = screen.getByRole('button', { name: '私訊' });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: '建立角色' });
  expect(screen.queryByRole('button', { name: /訪客登入/ })).toBeNull();
  fireEvent.change(screen.getByLabelText('角色名稱'), { target: { value: '雨音' } });
  await screen.findByText(/目前沒有可選的職業/);
  fireEvent.click(screen.getByRole('button', { name: '重試載入職業' }));
  await screen.findByRole('option', { name: '初心者' });
  expect(screen.getByDisplayValue('雨音')).toBeTruthy();
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(document.activeElement).toBe(trigger);
  expect(resume).not.toHaveBeenCalled();
});

it('建立後仍未確認身分只提供重讀，不能重送建角', async () => {
  const post = vi.fn(() => HttpResponse.json(created, { status: 201 }));
  server.use(http.post(base + '/guest-sessions', post));
  const { resume } = await open();
  await submitGuest();
  await screen.findByText(/尚未確認訪客身分/);
  expect(screen.queryByRole('button', { name: '建立角色' })).toBeNull();
  expect(resume).not.toHaveBeenCalled();
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  fireEvent.click(screen.getByRole('button', { name: '重試' }));
  await waitFor(() => {
    expect(resume).toHaveBeenCalledExactlyOnceWith(guest);
  });
  expect(post).toHaveBeenCalledOnce();
});

async function open() {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  const state = setup();
  await waitFor(() => {
    expect(state.client.isFetching()).toBe(0);
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  const trigger = screen.getByRole('button', { name: '申請加入' });
  trigger.focus();
  fireEvent.click(trigger);
  return { ...state, trigger };
}

it('在原畫面直接開啟快速登入，未選擇訪客前不讀職業，取消歸還焦點', async () => {
  const { trigger, resume, jobs } = await open();
  const dialog = screen.getByRole('dialog', { name: '快速登入' });
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(screen.getByRole('button', { name: /使用 Discord 登入/ }).hasAttribute('disabled')).toBe(
    false,
  );
  expect(screen.getByRole('tab', { name: '登入' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByLabelText('登入帳號')).toBeTruthy();
  expect(screen.queryByText('選擇加入方式')).toBeNull();
  expect(screen.queryByText('尚未開放')).toBeNull();
  expect(screen.getByRole('button', { name: /訪客登入/ }).hasAttribute('disabled')).toBe(false);
  expect(screen.queryByText('先進大廳')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(jobs).not.toHaveBeenCalled();
  expect(resume).not.toHaveBeenCalled();
});

it('快速登入時若另一分頁已登入，說明已改變並僅能返回', async () => {
  const { trigger, resume, jobs } = await open();
  server.use(http.get(base + '/me', () => HttpResponse.json(member)));
  notifySessionChanged();
  await screen.findByRole('dialog', { name: '身分已變更' });
  expect(screen.queryByRole('button', { name: /訪客登入/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '返回' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(jobs).not.toHaveBeenCalled();
  expect(resume).not.toHaveBeenCalled();
});

it.each([403, 429])('身分未知又遇到 %s 時能重試，成功後仍不接續先前的操作', async (status) => {
  const read = vi
    .fn<() => Response>()
    .mockImplementationOnce(() => problem(403, 'ACCESS_MEMBER_REQUIRED'))
    .mockImplementationOnce(() => {
      if (status === 403) return problem(403, 'ACCESS_FORBIDDEN');
      const response = problem(429, 'REQUEST_RATE_LIMITED');
      response.headers.set('Retry-After', '2');
      return response;
    })
    .mockImplementation(() => HttpResponse.json(member));
  server.use(http.get(base + '/me', read));
  const { client, resume } = setup();
  await waitFor(() => {
    expect(client.getQueryState(['identity', 'me'])?.status).toBe('error');
  });
  vi.useFakeTimers();
  try {
    notifySessionChanged();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(client.isFetching()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: '申請加入' }));
    expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBeTruthy();
    if (status === 429) {
      const blocked = screen.getByRole<HTMLButtonElement>('button', { name: '2 秒後可重試' });
      expect(blocked.disabled).toBe(true);
      fireEvent.click(blocked);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.getByRole('button', { name: '1 秒後可重試' })).toBe(blocked);
      expect(blocked.disabled).toBe(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(read).toHaveBeenCalledTimes(2);
    }
  } finally {
    vi.useRealTimers();
  }
  const retry = screen.getByRole('button', { name: '重試' });
  fireEvent.click(retry);
  await waitFor(() => {
    expect(client.getQueryData(['identity', 'me'])).toEqual(member);
  });
  expect(read).toHaveBeenCalledTimes(3);
  expect(resume).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: '身分已變更' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '返回' }));
  expect(resume).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '申請加入' }));
  expect(resume).toHaveBeenCalledExactlyOnceWith(member);
});

it('讀取身分失敗後可重試，確認未登入才開啟快速登入', async () => {
  server.use(http.get(base + '/me', () => problem(403, 'ACCESS_MEMBER_REQUIRED')));
  const { client, resume } = setup();
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  fireEvent.click(screen.getByRole('button', { name: '申請加入' }));
  expect(screen.getByRole('alert').textContent).toBeTruthy();
  expect(screen.queryByRole('button', { name: /訪客登入/ })).toBeNull();
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  fireEvent.click(screen.getByRole('button', { name: '重試' }));
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(resume).not.toHaveBeenCalled();
});
