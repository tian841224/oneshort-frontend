import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import { member, problem } from '../fixtures';
import { useGuestForm } from './use-guest-form';
import { useIdentityFlow } from './use-identity-flow';

const base = 'http://localhost:8080/api/v3';
const jobs = base + '/catalog/job-classes';
const guest = base + '/guest-sessions';
beforeEach(() => {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
});
const catalog: components['schemas']['ListCatalogJobClassItem'] = {
  items: [{ id: 0, name: '初心者' }],
  next_cursor: null,
};
const profile = { name: ' 雨音 ', job_class_id: 0, level: 200 };
const response: components['schemas']['IdentityGuestSessionResponse'] = {
  account: { id: '01a23ecd-c647-7234-ba54-08e800177607', kind: 'GUEST' },
  character: {
    ...profile,
    player_code: null,
    name: '雨音',
    id: '01a23ecd-c633-7065-999b-7083917dde3e',
  },
};

function limited() {
  const body: components['schemas']['Problem'] = {
    type: 'about:blank',
    status: 429,
    code: 'REQUEST_RATE_LIMITED',
    title: '',
    detail: '',
  };
  return HttpResponse.json(body, {
    status: 429,
    headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '3' },
  });
}

function setup(client = createQueryClient()) {
  const complete = vi.fn();
  function Fields() {
    const flow = useIdentityFlow();
    const form = useGuestForm({
      step: 'guest',
      me: flow.me,
      beginGuest: () => (created) => {
        if (created) complete(created);
      },
    });
    return (
      <form
        aria-label="建立訪客"
        onSubmit={(event) => {
          void form.submit(event);
        }}
      >
        <input aria-label="暱稱" {...form.fields.name} />
        <select aria-label="職業" {...form.fields.job_class_id}>
          <option value="">請選擇</option>
          {form.jobs?.map((job) => (
            <option value={job.id} key={job.id}>
              {job.name}
            </option>
          ))}
        </select>
        <input aria-label="等級" type="number" {...form.fields.level} />
        <button type="submit" disabled={!form.canSubmit}>
          建立
        </button>
        <button type="button" onClick={form.retryJobs} disabled={!form.canRetryJobs}>
          重試
        </button>
        {Object.values(form.errors).map((error) => (
          <p key={error.message}>{error.message}</p>
        ))}
        <p>{form.jobError}</p>
        <p>{form.submitError}</p>
        <p>{flow.error}</p>
        <button type="button" disabled={!flow.canRetry} onClick={flow.retry}>
          重讀身分
        </button>
        <output aria-label="等待秒數">{form.retrySeconds}</output>
      </form>
    );
  }
  const view = render(
    <QueryClientProvider client={client}>
      <Fields />
    </QueryClientProvider>,
  );
  return { ...view, complete };
}

function fill() {
  fireEvent.change(screen.getByLabelText('暱稱'), { target: { value: profile.name } });
  fireEvent.change(screen.getByLabelText('職業'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('等級'), { target: { value: '200' } });
}

function button(name: string) {
  return screen.getByRole<HTMLButtonElement>('button', { name });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

afterEach(() => {
  vi.useRealTimers();
});

it('載入職業後仍需選取，空選項不能變成職業 0，快速連按只建立一次', async () => {
  let body: unknown;
  const post = vi.fn(async ({ request }: { request: Request }) => {
    body = await request.json();
    return HttpResponse.json(response, { status: 201 });
  });
  server.use(
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, post),
  );
  const { complete } = setup();
  expect(button('建立').disabled).toBe(true);
  await screen.findByText('初心者');
  expect(button('建立').disabled).toBe(true);
  fireEvent.submit(screen.getByRole('form'));
  await screen.findByText(/請選擇職業/);
  expect(post).not.toHaveBeenCalled();
  fill();
  await waitFor(() => {
    expect(button('建立').disabled).toBe(false);
  });
  const form = screen.getByRole('form');
  fireEvent.submit(form);
  fireEvent.submit(form);
  await waitFor(() => {
    expect(complete).toHaveBeenCalledWith(response);
  });
  expect(post).toHaveBeenCalledOnce();
  expect(complete).toHaveBeenCalledOnce();
  expect(body).toEqual(profile);
});

it('後端欄位錯誤只標示已知欄位，保留使用者輸入與手動重送選項', async () => {
  const body: components['schemas']['Problem'] = {
    type: 'about:blank',
    status: 400,
    code: 'IDENTITY_PROFILE_INVALID',
    title: '',
    detail: '',
    errors: [
      { field: 'name', code: 'IDENTITY_PROFILE_INVALID', message: '此暱稱無法使用' },
      { field: 'constructor', code: 'unexpected', message: '其他欄位' },
    ],
  };
  server.use(
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, () =>
      HttpResponse.json(body, {
        status: 400,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    ),
  );
  const { complete } = setup();
  await screen.findByText('初心者');
  fill();
  await waitFor(() => {
    expect(button('建立').disabled).toBe(false);
  });
  fireEvent.click(button('建立'));
  await screen.findByText('此暱稱無法使用');
  expect(screen.getByText('請確認暱稱、職業和等級')).toBeDefined();
  expect(screen.queryByText('其他欄位')).toBeNull();
  expect(screen.getByLabelText<HTMLInputElement>('暱稱').value).toBe(profile.name);
  expect(screen.getByLabelText<HTMLSelectElement>('職業').value).toBe('0');
  fireEvent.change(screen.getByLabelText('暱稱'), { target: { value: '新暱稱' } });
  await waitFor(() => {
    expect(button('建立').disabled).toBe(false);
  });
  expect(complete).not.toHaveBeenCalled();
});

it('主檔跨來源連線失敗時自動重試三次，再由使用者重試並保留輸入', async () => {
  vi.useFakeTimers();
  const read = vi.fn(() => HttpResponse.error());
  server.use(http.get(jobs, read));
  setup();
  fireEvent.change(screen.getByLabelText('暱稱'), { target: { value: profile.name } });
  await advance(50);
  expect(read).toHaveBeenCalledOnce();
  for (const [index, delay] of [1000, 2000, 4000].entries()) {
    await advance(delay);
    expect(read).toHaveBeenCalledTimes(index + 2);
    await advance(50);
  }
  expect(screen.getByText(/無法連線到伺服器/)).toBeDefined();
  expect(button('建立').disabled).toBe(true);
  server.use(http.get(jobs, () => HttpResponse.json(catalog)));
  fireEvent.click(button('重試'));
  await advance(50);
  expect(screen.getByText('初心者')).toBeDefined();
  expect(screen.getByLabelText<HTMLInputElement>('暱稱').value).toBe(profile.name);
});

it('主檔回傳 429 時按回應秒數倒數，不自動重送，點選重試後才重讀', async () => {
  vi.useFakeTimers();
  const read = vi
    .fn<() => Response>()
    .mockImplementationOnce(limited)
    .mockImplementation(() => HttpResponse.json(catalog));
  server.use(http.get(jobs, read));
  setup();
  await advance(50);
  expect(screen.getByText(/操作太頻繁/)).toBeDefined();
  expect(screen.getByLabelText('等待秒數').textContent).toBe('3');
  await advance(2900);
  expect(button('重試').disabled).toBe(true);
  expect(screen.getByLabelText('等待秒數').textContent).toBe('1');
  await advance(100);
  expect(button('重試').disabled).toBe(false);
  expect(read).toHaveBeenCalledOnce();
  fireEvent.click(button('重試'));
  await advance(50);
  expect(read).toHaveBeenCalledTimes(2);
  expect(screen.getByText('初心者')).toBeDefined();
});

it('訪客寫入限流與離線期間都不能重送，連線恢復後仍需手動送出', async () => {
  vi.useFakeTimers();
  const post = vi.fn(limited);
  server.use(
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, post),
  );
  setup();
  await advance(50);
  fill();
  await advance(50);
  fireEvent.click(button('建立'));
  await advance(100);
  expect(screen.getByText(/操作太頻繁/)).toBeDefined();
  expect(button('建立').disabled).toBe(true);
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    fireEvent(window, new Event('offline'));
    await advance(3000);
    expect(button('建立').disabled).toBe(true);
  } finally {
    online.mockRestore();
    fireEvent(window, new Event('online'));
  }
  expect(button('建立').disabled).toBe(false);
  expect(post).toHaveBeenCalledOnce();
});

it('主檔沒有職業時停用建立，重試有資料後才可送出', async () => {
  server.use(http.get(jobs, () => HttpResponse.json({ ...catalog, items: [] })));
  setup();
  await screen.findByText('目前沒有可選的職業，請稍後重試');
  expect(button('建立').disabled).toBe(true);
  server.use(http.get(jobs, () => HttpResponse.json(catalog)));
  fireEvent.click(button('重試'));
  await screen.findByText('初心者');
  expect(button('建立').disabled).toBe(true);
  fill();
  await waitFor(() => {
    expect(button('建立').disabled).toBe(false);
  });
});

it('寫入遇到伺服器錯誤時不自動重試，只有再次送出才建立訪客', async () => {
  vi.useFakeTimers();
  const post = vi
    .fn<() => Response>()
    .mockReturnValueOnce(new HttpResponse(null, { status: 503 }))
    .mockImplementation(() => HttpResponse.json(response, { status: 201 }));
  server.use(
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, post),
  );
  const { complete } = setup();
  await advance(50);
  fill();
  await advance(50);
  fireEvent.click(button('建立'));
  await advance(50);
  await advance(10_000);
  expect(screen.getByText(/伺服器暫時無法處理/)).toBeDefined();
  expect(post).toHaveBeenCalledOnce();
  expect(complete).not.toHaveBeenCalled();
  fireEvent.click(button('建立'));
  await advance(50);
  expect(complete).toHaveBeenCalledWith(response);
  expect(post).toHaveBeenCalledTimes(2);
});

it('同一分頁關閉再開表單，仍要等建立訪客的限流結束', async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  const post = vi.fn(limited);
  server.use(
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, post),
  );
  const first = setup(client);
  await advance(50);
  fill();
  await advance(50);
  fireEvent.click(button('建立'));
  await advance(100);
  first.unmount();
  setup(client);
  fill();
  await advance(100);
  expect(button('建立').disabled).toBe(true);
  expect(screen.getByLabelText('等待秒數').textContent).toBe('3');
  await advance(2900);
  expect(button('建立').disabled).toBe(false);
  expect(post).toHaveBeenCalledOnce();
});

it('合併身分事件期間送出表單，不以先前的匿名身分建立訪客', async () => {
  vi.useFakeTimers();
  const post = vi.fn(() => HttpResponse.json(response, { status: 201 }));
  server.use(
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, post),
  );
  const { complete } = setup();
  await advance(50);
  fill();
  await advance(50);
  expect(button('建立').disabled).toBe(false);
  const read = vi.fn(() => HttpResponse.json(member));
  server.use(http.get(base + '/me', read));
  notifySessionChanged();
  fireEvent.submit(screen.getByRole('form'));
  await advance(150);
  expect(read).toHaveBeenCalledOnce();
  expect(post).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
  expect(button('建立').disabled).toBe(true);
});

it('建角遇到已登入時，身分重讀中或失敗後都禁止再次建立', async () => {
  let finish!: () => void;
  const delayed = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const read = vi
    .fn<() => Response | Promise<Response>>()
    .mockImplementationOnce(() => problem(401, 'ACCESS_SESSION_REQUIRED'))
    .mockImplementationOnce(async () => {
      await delayed;
      return problem(403, 'ACCESS_FORBIDDEN');
    })
    .mockImplementation(() => problem(401, 'ACCESS_SESSION_REQUIRED'));
  const post = vi.fn(() => problem(409, 'IDENTITY_ALREADY_AUTHENTICATED'));
  server.use(
    http.get(base + '/me', read),
    http.get(jobs, () => HttpResponse.json(catalog)),
    http.post(guest, post),
  );
  setup();
  await screen.findByText('初心者');
  fill();
  await waitFor(() => {
    expect(button('建立').disabled).toBe(false);
  });
  fireEvent.click(button('建立'));
  await waitFor(() => {
    expect(read).toHaveBeenCalledTimes(2);
  });
  await waitFor(() => {
    expect(button('建立').disabled).toBe(true);
  });
  fireEvent.submit(screen.getByRole('form'));
  await act(async () => {
    finish();
    await delayed;
  });
  await screen.findByText('你沒有權限執行這個操作');
  expect(button('建立').disabled).toBe(true);
  expect(post).toHaveBeenCalledOnce();
  fireEvent.submit(screen.getByRole('form'));
  fireEvent.click(button('重讀身分'));
  await waitFor(() => {
    expect(read).toHaveBeenCalledTimes(3);
  });
  await waitFor(() => {
    expect(button('建立').disabled).toBe(false);
  });
  expect(post).toHaveBeenCalledOnce();
});
