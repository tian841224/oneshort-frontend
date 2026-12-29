import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../../../contract/openapi.gen';
import { server } from '../../../mocks/server';
import { createQueryClient, notifySessionChanged } from '../../../shared/api';
import {
  base,
  guest,
  member,
  otherAccount,
  otherCharacter,
  pendingResponse,
  problem,
} from '../fixtures';
import { IdentityEntry, IdentityProvider, useRequestIdentity } from '../index';

const url = base + '/auth/quick-login';
const dialog = () => within(screen.getByRole('dialog'));
const action = (name: string | RegExp) => dialog().getByRole<HTMLButtonElement>('button', { name });
const tab = (name: string) => dialog().getByRole('tab', { name });
const field = (name: string) => dialog().getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const login = { account_name: 'OS9A', pin: '0123', intent: 'login' };
const actualMember = {
  ...member,
  account: { ...member.account, account_name: 'OS9A' },
  character: { ...guest.character, name: '青嵐', player_code: 'ABC123' },
  login_methods: { discord: false, pin: true },
};

function success(current: typeof member, ended = false) {
  server.use(http.get(base + '/me', () => HttpResponse.json(current)));
  const character = current.character;
  const result: components['schemas']['IdentityQuickLoginResponse'] = {
    account: {
      id: current.account.id,
      kind: current.account.kind,
    },
    character: character && {
      id: character.id,
      name: character.name,
      player_code: character.player_code,
      job_class_id: character.job_class_id,
      level: character.level,
    },
    guest_ended: ended ? { left_party: true, cancelled_applications: 3 } : null,
  };
  return HttpResponse.json(result, { headers: { 'X-Oneshort-Session': 'changed' } });
}

function setup(asGuest = false) {
  const client = createQueryClient();
  const resume = vi.fn();
  const jobs = vi.fn(() =>
    HttpResponse.json({
      items: [
        { id: 0, name: '初心者' },
        { id: 232, name: '主教' },
      ],
      next_cursor: null,
    }),
  );
  const check = vi.fn((accountName: string): Response | Promise<Response> =>
    HttpResponse.json({ account_name: accountName, status: 'REQUIRES_PIN' }),
  );
  const post = vi.fn<(body: unknown) => Response | Promise<Response>>(() => success(actualMember));
  server.use(
    http.get(base + '/me', () =>
      asGuest ? HttpResponse.json(guest) : problem(401, 'ACCESS_SESSION_REQUIRED'),
    ),
    http.get(base + '/catalog/job-classes', jobs),
    http.get(url + '/status', ({ request }) => {
      const params = new URL(request.url).searchParams;
      expect([...params.keys()]).toEqual(['account_name']);
      return check(params.get('account_name') ?? '');
    }),
    http.post(url, async ({ request }) => {
      expect(request.headers.has('Idempotency-Key')).toBe(false);
      expect(new URL(request.url).search).toBe('');
      return post(await request.json());
    }),
  );
  function Source() {
    const request = useRequestIdentity();
    return (
      <button
        type="button"
        onClick={() => {
          request(resume);
        }}
      >
        申請加入
      </button>
    );
  }
  const page = (showSource: boolean) => (
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <IdentityEntry />
        {showSource && <Source />}
      </IdentityProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(page(true));
  function removeSource() {
    rerender(page(false));
  }
  return { client, resume, jobs, check, post, removeSource };
}

async function open(asGuest = false) {
  const state = setup(asGuest);
  if (asGuest) {
    fireEvent.click(await screen.findByRole('button', { name: /雨音/ }));
    fireEvent.click(screen.getByRole('button', { name: '登入／成為會員' }));
  } else {
    await screen.findByRole('button', { name: '登入' });
    fireEvent.click(screen.getByRole('button', { name: '申請加入' }));
  }
  return state;
}

async function credentials(label = '登入') {
  fill('登入帳號', label === '登入' ? ' os9a ' : ' Maple156 ');
  fill('PIN', '0123');
  await waitFor(() => {
    expect(action(label).disabled).toBe(false);
  });
}

async function startUpgrade() {
  const state = await open(true);
  state.check.mockImplementation((accountName) =>
    HttpResponse.json({ account_name: accountName, status: 'AVAILABLE' }),
  );
  fireEvent.click(tab('註冊'));
  expect(screen.getByRole('dialog', { name: '成為會員' })).toBeTruthy();
  expect(screen.queryByLabelText('角色名稱')).toBeNull();
  expect(screen.queryByText('使用 Discord 登入')).toBeNull();
  expect(screen.queryByText('訪客登入')).toBeNull();
  await credentials('下一步');
  return state;
}

async function upgrade() {
  const state = await startUpgrade();
  fireEvent.click(action('下一步'));
  await screen.findByRole('option', { name: '初心者' });
  expect(state.post).not.toHaveBeenCalled();
  return state;
}

it.each([
  ['登入', '登入'],
  ['註冊', '建立會員'],
])('%s帳號不足四碼時不查詢也不送出', async (name, label) => {
  const { check, post } = await open();
  fireEvent.click(tab(name));
  fill('登入帳號', ' Ab3 ');
  fill('PIN', '0123');
  await screen.findByText('登入帳號請輸入 4 至 16 碼半形英數字。');
  fireEvent.blur(field('登入帳號'));
  expect(action(label).disabled).toBe(true);
  const form = field('PIN').form;
  if (!form) throw new Error('PIN 必須位於表單中');
  fireEvent.submit(form);
  expect(check).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});

it('原頁登入使用正規化帳號、保留 PIN 前導零，身分核對完成後只接續一次', async () => {
  const { check, post, resume, jobs, client } = await open();
  const gate = pendingResponse();
  post.mockImplementationOnce(() => gate.promise);
  expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
  expect(tab('登入').getAttribute('aria-selected')).toBe('true');
  expect(field('PIN').type).toBe('password');
  expect(screen.queryByLabelText('角色代碼')).toBeNull();
  expect(action('登入').disabled).toBe(true);
  await credentials();
  expect(check).not.toHaveBeenCalled();
  fireEvent.click(action('登入'));
  await waitFor(() => {
    expect(post).toHaveBeenCalledOnce();
  });
  const pending = client
    .getMutationCache()
    .getAll()
    .filter((m) => m.state.status === 'pending');
  expect(pending).toHaveLength(1);
  expect(pending[0]?.state.variables).toBeUndefined();
  gate.resolve(success(actualMember));
  await waitFor(() => {
    expect(resume).toHaveBeenCalledExactlyOnceWith(actualMember);
  });
  expect(check).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledExactlyOnceWith(login);
  expect(jobs).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(
    client
      .getMutationCache()
      .getAll()
      .map((m) => m.state.variables)
      .filter(Boolean),
  ).toEqual([]);
});

it('註冊離開帳號欄位就查詢占用狀態，改填可用帳號後可繼續', async () => {
  const { check, post } = await open();
  fireEvent.click(tab('註冊'));
  fill('登入帳號', ' Azure ');
  fireEvent.blur(field('登入帳號'));
  await screen.findByText('這個登入帳號已被使用，請換一組。');
  expect(check).toHaveBeenCalledExactlyOnceWith('AZURE');
  expect(field('登入帳號').getAttribute('aria-invalid')).toBe('true');
  expect(post).not.toHaveBeenCalled();
  await credentials('建立會員');
  expect(screen.queryByText(/已被使用/)).toBeNull();
});

it('登入不先送出帳號查詢，無效帳號和 PIN 一律由登入結果判斷', async () => {
  const { check, post } = await open();
  post.mockImplementationOnce(() => problem(401, 'IDENTITY_INVALID_CREDENTIALS'));
  await credentials();
  fireEvent.blur(field('登入帳號'));
  fireEvent.click(action('登入'));
  await screen.findByText('登入帳號或 PIN 有誤，請重新輸入。');
  expect(check).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledExactlyOnceWith(login);
});

it('訪客登入既有帳號前先確認，取消回填，確認成功只讀回會員，無退出後提示', async () => {
  const { post } = await open(true);
  post.mockImplementation(() => success(member, true));
  await credentials();
  fireEvent.click(action('登入'));
  await screen.findByRole('dialog', { name: '登入既有帳號？' });
  expect(screen.getByText('退出訪客身分後，你會離開目前的隊伍，訪客資料也不會保留。')).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(action('取消'));
  expect(field('登入帳號').value).toBe(' os9a ');
  expect(field('PIN').value).toBe('0123');
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(action('登入'));
  await screen.findByRole('dialog', { name: '登入既有帳號？' });
  fireEvent.click(action('確認登入'));
  await screen.findByRole('button', { name: '會員' });
  await screen.findByRole('dialog', { name: '建立角色' });
  expect(screen.queryByRole('dialog', { name: '角色清單' })).toBeNull();
  fireEvent.click(action('取消'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(post).toHaveBeenCalledExactlyOnceWith(login);
  expect(screen.queryByText(/退出|離開|申請筆數/)).toBeNull();
});

it('登入直接呈現兩個替代入口，註冊只填帳號和 PIN，成功後直接建角，取消仍保有會員身分', async () => {
  const { check, post, resume, jobs } = await open();
  check.mockImplementation((accountName) =>
    HttpResponse.json({ account_name: accountName, status: 'AVAILABLE' }),
  );
  post.mockImplementationOnce(() => success(member));
  const panel = screen.getByRole('dialog');
  expect(action('使用 Discord 登入').disabled).toBe(false);
  expect(action('訪客登入').disabled).toBe(false);
  fireEvent.keyDown(tab('登入'), { key: 'ArrowRight' });
  expect(tab('註冊').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(tab('註冊'));
  expect(screen.getByRole('dialog', { name: '建立會員' })).toBe(panel);
  expect(screen.queryByText('使用 Discord 登入')).toBeNull();
  expect(screen.queryByText('訪客登入')).toBeNull();
  expect(Array.from(panel.querySelectorAll('label'), (l) => l.textContent)).toEqual([
    '登入帳號',
    'PIN',
  ]);
  fill('登入帳號', 'a9');
  fill('PIN', '0123');
  expect(action('建立會員').disabled).toBe(true);
  expect(jobs).not.toHaveBeenCalled();
  await credentials('建立會員');
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(action('建立會員'));
  await screen.findByRole('dialog', { name: '建立角色' });
  expect(post).toHaveBeenCalledExactlyOnceWith({
    account_name: 'MAPLE156',
    pin: '0123',
    intent: 'register',
  });
  expect(screen.queryByLabelText('PIN')).toBeNull();
  expect(screen.queryByText('角色清單')).toBeNull();
  expect(resume).not.toHaveBeenCalled();
  expect(field('角色代碼').required).toBe(true);
  expect(
    Array.from(screen.getByRole('dialog').querySelectorAll('label'), (l) => l.textContent),
  ).toEqual(['角色名稱', '角色代碼', '職業', '等級']);
  fireEvent.click(action('取消'));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '會員' }));
  fireEvent.click(screen.getByRole('button', { name: '建立角色' }));
  expect(screen.getByRole('dialog', { name: '建立角色' })).toBeTruthy();
  expect(resume).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledOnce();
});

it('首次建角送出後來源卸載，只更新會員角色，不接續操作或再開視窗', async () => {
  const { post, resume, removeSource } = await open();
  post.mockImplementationOnce(() => success(member));
  await credentials();
  fireEvent.click(action('登入'));
  await screen.findByRole('dialog', { name: '建立角色' });
  await screen.findByRole('option', { name: '初心者' });
  const gate = pendingResponse();
  const create = vi.fn(() => gate.promise);
  server.use(http.post(base + '/me/characters', create));
  fill('角色名稱', '青嵐');
  fill('角色代碼', 'ABC123');
  fill('職業', '0');
  fill('等級', '1');
  await waitFor(() => {
    expect(action('建立角色').disabled).toBe(false);
  });
  fireEvent.click(action('建立角色'));
  await waitFor(() => {
    expect(create).toHaveBeenCalledOnce();
  });
  removeSource();
  expect(screen.queryByRole('dialog')).toBeNull();
  server.use(http.get(base + '/me', () => HttpResponse.json(actualMember)));
  gate.resolve(HttpResponse.json(actualMember.character, { status: 201 }));
  await screen.findByRole('button', { name: /青嵐.*#ABC123/ });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(resume).not.toHaveBeenCalled();
});

it('訪客升級帶入職業 0 且可編輯，只補齊角色代碼才可提交，不顯示退出確認', async () => {
  const { post } = await upgrade();
  expect(screen.getByRole('dialog', { name: '確認角色資料' })).toBeTruthy();
  expect(screen.queryByText(/已帶入訪客資料|僅本人可見/)).toBeNull();
  expect(screen.queryByLabelText('登入帳號')).toBeNull();
  expect(
    Array.from(screen.getByRole('dialog').querySelectorAll('label'), (l) => l.textContent),
  ).toEqual(['角色名稱', '角色代碼', '職業', '等級']);
  expect(field('角色名稱').value).toBe('雨音');
  expect(field('職業').value).toBe('0');
  expect(field('等級').value).toBe('1');
  expect(field('角色代碼').value).toBe('');
  expect(field('角色代碼').getAttribute('aria-describedby')).toBeTruthy();
  expect(action('確認升級').disabled).toBe(true);
  fill('角色名稱', '青嵐');
  fill('等級', '156');
  fill('角色代碼', ' aBc123 ');
  await waitFor(() => {
    expect(action('確認升級').disabled).toBe(false);
  });
  fireEvent.click(action('確認升級'));
  await screen.findByRole('button', { name: /青嵐/ });
  expect(post).toHaveBeenCalledExactlyOnceWith({
    account_name: 'MAPLE156',
    pin: '0123',
    intent: 'register',
    name: '青嵐',
    job_class_id: 0,
    level: 156,
    player_code: 'ABC123',
  });
  expect(screen.queryByText(/退出訪客身分後/)).toBeNull();
});

it.each([
  ['IDENTITY_ACCOUNT_NAME_TAKEN', '登入帳號', '這個登入帳號已被使用，請換一組。', 'maple200'],
  ['IDENTITY_PLAYER_CODE_TAKEN', '角色代碼', '這個角色代碼已被使用，請換一組。', 'z89012'],
] as const)(
  '查詢後才發生 %s，保留訪客與升級資料，改碼後才可再次註冊',
  async (code, label, message, next) => {
    const { check, post, client } = await upgrade();
    post.mockImplementationOnce(() => problem(409, code));
    fill('角色代碼', 'abc123');
    fill('等級', '199');
    await waitFor(() => {
      expect(action('確認升級').disabled).toBe(false);
    });
    fireEvent.click(action('確認升級'));
    await screen.findByText(message);
    expect(field(label).getAttribute('aria-invalid')).toBe('true');
    expect(client.getQueryData(['identity', 'me'])).toEqual(guest);
    expect(check).toHaveBeenCalledWith('MAPLE156');
    expect(post).toHaveBeenCalledOnce();
    if (label === '登入帳號') {
      expect(tab('註冊').getAttribute('aria-selected')).toBe('true');
      expect(field('PIN').value).toBe('0123');
      expect(action('下一步').disabled).toBe(true);
      fill(label, next);
      await waitFor(() => {
        expect(action('下一步').disabled).toBe(false);
      });
      fireEvent.click(action('下一步'));
      await screen.findByLabelText('角色名稱');
      expect(field('角色代碼').value).toBe('abc123');
    } else {
      expect(action('確認升級').disabled).toBe(true);
      fill(label, next);
    }
    expect(field('等級').value).toBe('199');
    expect(field('角色名稱').value).toBe('雨音');
    await waitFor(() => {
      expect(action('確認升級').disabled).toBe(false);
    });
    fireEvent.click(action('確認升級'));
    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(post.mock.calls[1]?.[0]).toMatchObject({
      intent: 'register',
      [label === '登入帳號' ? 'account_name' : 'player_code']: next.toUpperCase(),
    });
  },
);

it.each([true, false])(
  '升級資料遭拒時重讀身分，只有原訪客仍有效才保留表單，失效 %s',
  async (expired) => {
    const { post, client } = await upgrade();
    const read = vi.fn(() =>
      expired ? problem(401, 'ACCESS_SESSION_REQUIRED') : HttpResponse.json(guest),
    );
    post.mockImplementationOnce(() => {
      server.use(http.get(base + '/me', read));
      return problem(400, 'REQUEST_VALIDATION_FAILED');
    });
    fill('角色代碼', 'abc123');
    await waitFor(() => {
      expect(action('確認升級').disabled).toBe(false);
    });
    fireEvent.click(action('確認升級'));
    await waitFor(() => {
      expect(read).toHaveBeenCalledOnce();
      expect(client.getQueryData(['identity', 'me'])).toEqual(expired ? null : guest);
    });
    if (expired) {
      await screen.findByRole('dialog', { name: '身分已變更' });
      expect(screen.queryByLabelText('角色代碼')).toBeNull();
    } else {
      expect(field('角色代碼').value).toBe('abc123');
      expect(field('角色名稱').value).toBe('雨音');
      expect(screen.getByRole('alert').textContent).toContain('輸入的資料格式不正確');
    }
    expect(post).toHaveBeenCalledOnce();
  },
);

it('註冊先查到占用時不送出，使用者切回登入後才可以登入既有帳號', async () => {
  const { check, post } = await startUpgrade();
  check.mockImplementation((accountName) =>
    HttpResponse.json({ account_name: accountName, status: 'REQUIRES_PIN' }),
  );
  fireEvent.click(action('下一步'));
  await screen.findByText('這個登入帳號已被使用，請換一組。');
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(tab('登入'));
  expect(screen.queryByLabelText('角色代碼')).toBeNull();
  await credentials();
  fireEvent.click(action('登入'));
  await screen.findByRole('dialog', { name: '登入既有帳號？' });
  fireEvent.click(action('確認登入'));
  await waitFor(() => {
    expect(post).toHaveBeenCalledExactlyOnceWith(login);
  });
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it('登入失敗只顯示通用訊息，保留登入帳號而不自動建立會員，改 PIN 後能重試', async () => {
  const { post, resume } = await open();
  post.mockImplementationOnce(() => problem(401, 'IDENTITY_INVALID_CREDENTIALS'));
  await credentials();
  fireEvent.click(action('登入'));
  await screen.findByText('登入帳號或 PIN 有誤，請重新輸入。');
  expect(tab('登入').getAttribute('aria-selected')).toBe('true');
  expect(field('PIN').getAttribute('aria-invalid')).toBe('true');
  expect(action('登入').disabled).toBe(true);
  expect(resume).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledExactlyOnceWith(login);
  fill('PIN', '0099');
  await waitFor(() => {
    expect(action('登入').disabled).toBe(false);
  });
});

it('PIN 節流以 Retry-After 倒數，關閉重開仍生效，不記住 PIN 或自動送出', async () => {
  const { post } = await open();
  post.mockImplementation(() => {
    const limited = problem(429, 'IDENTITY_TOO_MANY_ATTEMPTS');
    limited.headers.set('Retry-After', '3');
    return limited;
  });
  await credentials();
  vi.useFakeTimers();
  const tick = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  try {
    fireEvent.click(action('登入'));
    await tick(100);
    expect(screen.getByText('PIN 錯誤次數過多，請稍後再試。')).toBeTruthy();
    expect(action('3 秒後可重試').disabled).toBe(true);
    fireEvent.click(action('取消'));
    fireEvent.click(screen.getByRole('button', { name: '申請加入' }));
    expect(field('PIN').value).toBe('');
    await tick(1000);
    expect(action('2 秒後可重試').disabled).toBe(true);
    fill('登入帳號', 'os9a');
    fill('PIN', '0099');
    await tick(2000);
    expect(action('登入').disabled).toBe(false);
    expect(post).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('PIN 倒數結束後遇到一般限流，只提示這次的原因', async () => {
  const { post } = await open();
  const pin = problem(429, 'IDENTITY_TOO_MANY_ATTEMPTS');
  const busy = problem(429, 'REQUEST_RATE_LIMITED');
  pin.headers.set('Retry-After', '2');
  busy.headers.set('Retry-After', '5');
  post.mockReturnValueOnce(pin).mockReturnValueOnce(busy);
  await credentials();
  vi.useFakeTimers();
  try {
    fireEvent.click(action('登入'));
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.getByText('PIN 錯誤次數過多，請稍後再試。')).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(action('登入').disabled).toBe(false);
    fireEvent.click(action('登入'));
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(action('5 秒後可重試').disabled).toBe(true);
    expect(screen.getByText('操作太頻繁，請稍後再試')).toBeTruthy();
    expect(screen.queryByText(/PIN 錯誤次數過多/)).toBeNull();
    expect(field('PIN').getAttribute('aria-invalid')).toBe('false');
  } finally {
    vi.useRealTimers();
  }
});

it('送出中鎖住取消和切換頁籤，失敗不會自動重送', async () => {
  const { post } = await open();
  const gate = pendingResponse();
  post.mockImplementationOnce(() => gate.promise);
  await credentials();
  fireEvent.click(action('登入'));
  await waitFor(() => {
    expect(post).toHaveBeenCalledOnce();
  });
  expect(action('登入中…').disabled).toBe(true);
  expect(action('訪客登入').disabled).toBe(true);
  expect(action('取消').disabled).toBe(true);
  expect(action('關閉').disabled).toBe(true);
  expect(tab('註冊').hasAttribute('disabled')).toBe(true);
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
  gate.resolve(HttpResponse.error());
  await screen.findByText(/無法連線到伺服器/);
  expect(post).toHaveBeenCalledOnce();
  expect(field('PIN').value).toBe('0123');
});

it('檢查登入帳號期間換了訪客，不得替別人提交原表單', async () => {
  const { post, check } = await startUpgrade();
  const gate = pendingResponse();
  check.mockImplementationOnce(() => gate.promise);
  fireEvent.click(action('下一步'));
  await waitFor(() => {
    expect(check).toHaveBeenCalledOnce();
  });
  server.use(http.get(base + '/me', () => HttpResponse.json(otherAccount)));
  notifySessionChanged();
  await screen.findByRole('dialog', { name: '身分已變更' });
  await act(async () => {
    gate.resolve(HttpResponse.json({ account_name: 'MAPLE156', status: 'AVAILABLE' }));
    await gate.promise;
  });
  expect(post).not.toHaveBeenCalled();
});

it.each([true, false])(
  '登入回應前已讀回會員，只有帳號與角色皆符合才接續，符合 %s',
  async (same) => {
    const { post, client, resume } = await open();
    const gate = pendingResponse();
    post.mockImplementationOnce(() => gate.promise);
    await credentials();
    fireEvent.click(action('登入'));
    await waitFor(() => {
      expect(post).toHaveBeenCalledOnce();
    });
    const observed = same ? actualMember : member;
    server.use(http.get(base + '/me', () => HttpResponse.json(observed)));
    notifySessionChanged();
    await waitFor(() => {
      expect(client.getQueryData(['identity', 'me'])).toEqual(observed);
    });
    expect(resume).not.toHaveBeenCalled();
    gate.resolve(success(actualMember));
    if (same) {
      await waitFor(() => {
        expect(resume).toHaveBeenCalledExactlyOnceWith(actualMember);
      });
    } else {
      await screen.findByRole('dialog', { name: '身分已變更' });
      await waitFor(() => {
        expect(client.getQueryData(['identity', 'me'])).toEqual(actualMember);
      });
      expect(resume).not.toHaveBeenCalled();
    }
  },
);

it('已選職業不在更新後的清單中時，禁止沿用失效的職業升級', async () => {
  const { client, post } = await upgrade();
  fill('角色代碼', 'abc123');
  await waitFor(() => {
    expect(action('確認升級').disabled).toBe(false);
  });
  act(() => {
    client.setQueryData(['catalog', 'job-classes'], [{ id: 232, name: '主教' }]);
  });
  await waitFor(() => {
    expect(action('確認升級').disabled).toBe(true);
  });
  expect(field('職業').value).toBe('');
  expect(post).not.toHaveBeenCalled();
  fill('職業', '232');
  await waitFor(() => {
    expect(action('確認升級').disabled).toBe(false);
  });
});

it.each(['account', 'character'])('訪客原地升級傳回不同的 %s 時提示身分已變更', async (kind) => {
  const { post, client } = await upgrade();
  const unexpected =
    kind === 'account'
      ? { ...actualMember, account: { ...actualMember.account, id: otherAccount.account.id } }
      : {
          ...actualMember,
          character: { ...actualMember.character, id: otherCharacter.character.id },
        };
  post.mockImplementationOnce(() => success(unexpected));
  fill('角色代碼', 'ABC123');
  await waitFor(() => {
    expect(action('確認升級').disabled).toBe(false);
  });
  fireEvent.click(action('確認升級'));
  await screen.findByRole('dialog', { name: '身分已變更' });
  await waitFor(() => {
    expect(client.getQueryData(['identity', 'me'])).toEqual(unexpected);
  });
  expect(post).toHaveBeenCalledOnce();
});

it.each([false, true])('帳號查詢限流不阻擋登入，切換前已收到限制 %s', async (before) => {
  const { post, check } = await open();
  const gate = pendingResponse();
  const limited = problem(429, 'REQUEST_RATE_LIMITED');
  limited.headers.set('Retry-After', '20');
  check.mockImplementationOnce(() => gate.promise);
  fireEvent.click(tab('註冊'));
  await credentials('建立會員');
  fireEvent.blur(field('登入帳號'));
  await waitFor(() => {
    expect(check).toHaveBeenCalledOnce();
  });
  if (!before) fireEvent.click(tab('登入'));
  await act(async () => {
    gate.resolve(limited);
    await gate.promise;
  });
  if (before) {
    await screen.findByRole('button', { name: /秒後可重試/ });
    fireEvent.click(tab('登入'));
  }
  await waitFor(() => {
    expect(action('登入').disabled).toBe(false);
  });
  fireEvent.click(tab('註冊'));
  if (before) expect(action(/秒後可重試/).disabled).toBe(true);
  else expect(action('建立會員').disabled).toBe(false);
  expect(check).toHaveBeenCalledOnce();
  expect(post).not.toHaveBeenCalled();
});

it('註冊來源卸載後才收到查詢限流，不影響重新開啟的註冊表單', async () => {
  const { check, post, removeSource, client } = await open();
  const gate = pendingResponse();
  const limited = problem(429, 'REQUEST_RATE_LIMITED');
  limited.headers.set('Retry-After', '30');
  check.mockImplementationOnce(() => gate.promise);
  fireEvent.click(tab('註冊'));
  await credentials('建立會員');
  fireEvent.blur(field('登入帳號'));
  await waitFor(() => {
    expect(check).toHaveBeenCalledOnce();
  });
  removeSource();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '登入' }));
  fireEvent.click(tab('註冊'));
  fill('登入帳號', 'Fern2026');
  fill('PIN', '0350');
  await act(async () => {
    gate.resolve(limited);
    await gate.promise;
  });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
  });
  expect(action('建立會員').disabled).toBe(false);
  check.mockImplementationOnce((name) =>
    HttpResponse.json({ account_name: name, status: 'AVAILABLE' }),
  );
  post.mockImplementationOnce(() => success(member));
  fireEvent.click(action('建立會員'));
  await screen.findByRole('dialog', { name: '建立角色' });
  expect(post).toHaveBeenCalledExactlyOnceWith({
    account_name: 'FERN2026',
    pin: '0350',
    intent: 'register',
  });
});

it.each([
  ['來源卸載', 'AVAILABLE'],
  ['切換頁籤', 'AVAILABLE'],
  ['改填再還原', 'AVAILABLE'],
  ['來源卸載', 'REQUIRES_PIN'],
] as const)('%s，再查同一帳號時忽略舊限流並等候新結果 %s', async (change, status) => {
  const { check, post, removeSource, client } = await open();
  const previous = pendingResponse();
  const current = pendingResponse();
  const result = HttpResponse.json({ account_name: 'MAPLE156', status });
  const limited = problem(429, 'REQUEST_RATE_LIMITED');
  limited.headers.set('Retry-After', '30');
  check
    .mockImplementationOnce(() => previous.promise)
    .mockImplementationOnce(() => current.promise);
  post.mockImplementationOnce(() => success(member));
  fireEvent.click(tab('註冊'));
  await credentials('建立會員');
  fireEvent.blur(field('登入帳號'));
  try {
    await waitFor(() => {
      expect(check).toHaveBeenCalledOnce();
    });
    if (change === '來源卸載') {
      removeSource();
      fireEvent.click(screen.getByRole('button', { name: '登入' }));
      fireEvent.click(tab('註冊'));
      await credentials('建立會員');
    } else if (change === '切換頁籤') {
      fireEvent.click(tab('登入'));
      fireEvent.click(tab('註冊'));
    } else {
      fill('登入帳號', 'OTHER97');
      fill('登入帳號', 'Maple156');
    }
    await waitFor(() => {
      expect(action('建立會員').disabled).toBe(false);
    });
    fireEvent.blur(field('登入帳號'));
    await waitFor(() => {
      expect(check.mock.calls).toEqual([['MAPLE156'], ['MAPLE156']]);
    });
    await act(async () => {
      previous.resolve(limited);
      await previous.promise;
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(1);
    });
    expect(screen.queryByRole('button', { name: /秒後可重試/ })).toBeNull();
    expect(action('建立會員').disabled).toBe(false);
    fireEvent.click(action('建立會員'));
    current.resolve(result);
    if (status === 'REQUIRES_PIN') {
      await screen.findByText('這個登入帳號已被使用，請換一組。');
      expect(action('建立會員').disabled).toBe(true);
      expect(tab('註冊').getAttribute('aria-selected')).toBe('true');
      expect(check.mock.calls).toEqual([['MAPLE156'], ['MAPLE156']]);
      expect(post).not.toHaveBeenCalled();
      return;
    }
    await screen.findByRole('dialog', { name: '建立角色' });
    expect(check.mock.calls).toEqual([['MAPLE156'], ['MAPLE156']]);
    expect(post).toHaveBeenCalledExactlyOnceWith({
      account_name: 'MAPLE156',
      intent: 'register',
      pin: '0123',
    });
  } finally {
    previous.resolve(limited);
    current.resolve(result);
  }
});

it('同一帳號欄位離開後立即送出，等待中的可用性查詢只送一次', async () => {
  const { check, post } = await open();
  const gate = pendingResponse();
  check.mockImplementationOnce(() => gate.promise);
  post.mockImplementationOnce(() => success(member));
  fireEvent.click(tab('註冊'));
  await credentials('建立會員');
  fireEvent.blur(field('登入帳號'));
  await waitFor(() => {
    expect(check).toHaveBeenCalledOnce();
  });
  fireEvent.click(action('建立會員'));
  gate.resolve(HttpResponse.json({ account_name: 'MAPLE156', status: 'AVAILABLE' }));
  await screen.findByRole('dialog', { name: '建立角色' });
  expect(check).toHaveBeenCalledOnce();
  expect(post).toHaveBeenCalledOnce();
});

it('帳號查詢暫時無法使用時重試讀取，只註冊一次', async () => {
  const { check, post } = await open();
  check
    .mockImplementationOnce(() => problem(503, 'SYSTEM_INTERNAL_ERROR'))
    .mockImplementationOnce((name) =>
      HttpResponse.json({ account_name: name, status: 'AVAILABLE' }),
    );
  post.mockImplementationOnce(() => success(member));
  fireEvent.click(tab('註冊'));
  await credentials('建立會員');
  fireEvent.click(action('建立會員'));
  await screen.findByRole('dialog', { name: '建立角色' }, { timeout: 3500 });
  expect(check).toHaveBeenCalledTimes(2);
  expect(post).toHaveBeenCalledExactlyOnceWith({
    account_name: 'MAPLE156',
    intent: 'register',
    pin: '0123',
  });
});

it('註冊查詢被其他頁籤的回應超車時，不覆蓋登入帳號的檢查結果', async () => {
  const { check, post } = await open();
  const gate = pendingResponse();
  check.mockImplementationOnce(() => gate.promise);
  fireEvent.click(tab('註冊'));
  await credentials('建立會員');
  fireEvent.blur(field('登入帳號'));
  await waitFor(() => {
    expect(check).toHaveBeenCalledOnce();
  });
  fireEvent.click(tab('登入'));
  await act(async () => {
    gate.resolve(HttpResponse.json({ account_name: 'MAPLE156', status: 'REQUIRES_PIN' }));
    await gate.promise;
  });
  expect(screen.queryByText(/已被使用/)).toBeNull();
  await waitFor(() => {
    expect(action('登入').disabled).toBe(false);
  });
  fireEvent.click(action('登入'));
  await waitFor(() => {
    expect(post).toHaveBeenCalledExactlyOnceWith({ ...login, account_name: 'MAPLE156' });
  });
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it('訪客升級確認前可以返回修改登入帳號，保留已填資料，關閉才放棄', async () => {
  const { post } = await upgrade();
  fill('角色代碼', 'ab1234');
  fill('角色名稱', '小霧');
  fireEvent.click(action('返回'));
  expect(field('PIN').value).toBe('0123');
  expect(field('登入帳號').value).toBe(' Maple156 ');
  fireEvent.click(action('下一步'));
  await screen.findByLabelText('角色代碼');
  expect(field('角色代碼').value).toBe('ab1234');
  expect(field('角色名稱').value).toBe('小霧');
  fireEvent.click(action('關閉'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /訪客.*雨音/ })).toBeTruthy();
});

function stubDiscord(url = 'https://discord.com/oauth2/authorize?state=abc') {
  const assign = vi.fn();
  vi.stubGlobal('location', {
    href: 'http://localhost:3000/?room=12#chat',
    origin: 'http://localhost:3000',
    pathname: '/',
    search: '?room=12',
    hash: '#chat',
    assign,
  });
  const authorize = vi.fn((intent: string | null): Response | Promise<Response> => {
    expect(intent).toBe('login');
    return HttpResponse.json({ authorize_url: url });
  });
  server.use(
    http.get(base + '/auth/discord/authorize', ({ request }) =>
      authorize(new URL(request.url).searchParams.get('intent')),
    ),
  );
  return { assign, authorize };
}

describe('使用 Discord 登入', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('未登入時直接前往 Discord 並記住原頁，離開前不能重按，按上一頁回來可再試', async () => {
    const { assign, authorize } = stubDiscord();
    await open();
    fireEvent.click(action('使用 Discord 登入'));
    fireEvent.click(action('使用 Discord 登入'));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledExactlyOnceWith(
        'https://discord.com/oauth2/authorize?state=abc',
      );
    });
    expect(authorize).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem('oneshort.return-to')).toBe('/?room=12#chat');
    for (const name of ['使用 Discord 登入', '訪客登入', '取消', '關閉']) {
      expect(action(name).disabled).toBe(true);
    }
    fireEvent(window, new Event('pageshow'));
    expect(action('使用 Discord 登入').disabled).toBe(false);
  });

  it('前往 Discord 時若沒有真的離開頁面，稍後恢復操作', async () => {
    const { assign } = stubDiscord();
    await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      fireEvent.click(action('使用 Discord 登入'));
      await vi.waitFor(() => {
        expect(assign).toHaveBeenCalledOnce();
      });
      expect(action('取消').disabled).toBe(true);
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      for (const name of ['使用 Discord 登入', '訪客登入', '取消', '關閉']) {
        expect(action(name).disabled).toBe(false);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('按上一頁回來後再次前往 Discord，不會被前一次的逾時提早恢復', async () => {
    const { assign } = stubDiscord();
    await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      fireEvent.click(action('使用 Discord 登入'));
      await vi.waitFor(() => {
        expect(assign).toHaveBeenCalledOnce();
      });
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      fireEvent(window, new Event('pageshow'));
      fireEvent.click(action('使用 Discord 登入'));
      await vi.waitFor(() => {
        expect(assign).toHaveBeenCalledTimes(2);
      });
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(action('使用 Discord 登入').disabled).toBe(true);
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(action('使用 Discord 登入').disabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['還沒按', false],
    ['正在取得授權網址', true],
  ])('%s時目前身分變成無法確認，就不前往 Discord', async (_, started) => {
    const { assign, authorize } = stubDiscord();
    const { client } = await open();
    const gate = pendingResponse();
    authorize.mockImplementationOnce(() => gate.promise);
    if (started) {
      fireEvent.click(action('使用 Discord 登入'));
      await waitFor(() => {
        expect(authorize).toHaveBeenCalledOnce();
      });
    }
    server.use(http.get(base + '/me', () => problem(429, 'REQUEST_RATE_LIMITED')));
    notifySessionChanged();
    await waitFor(() => {
      expect(client.getQueryState(['identity', 'me'])?.status).toBe('error');
    });
    await act(async () => {
      gate.resolve(HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize' }));
      await gate.promise;
    });
    await waitFor(() => {
      expect(action('取消').disabled).toBe(false);
    });
    expect(action('使用 Discord 登入').disabled).toBe(true);
    fireEvent.click(action('使用 Discord 登入'));
    expect(authorize).toHaveBeenCalledTimes(started ? 1 : 0);
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
  });

  it('重讀身分期間不能前往 Discord，讀完後恢復', async () => {
    const { assign, authorize } = stubDiscord();
    const { client } = await open();
    const gate = pendingResponse();
    server.use(http.get(base + '/me', () => gate.promise));
    act(() => {
      void client.refetchQueries({ queryKey: ['identity', 'me'] });
    });
    await waitFor(() => {
      expect(action('使用 Discord 登入').disabled).toBe(true);
    });
    fireEvent.click(action('使用 Discord 登入'));
    expect(authorize).not.toHaveBeenCalled();
    gate.resolve(problem(401, 'ACCESS_SESSION_REQUIRED'));
    await waitFor(() => {
      expect(action('使用 Discord 登入').disabled).toBe(false);
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it('取得授權網址時開始重讀身分，就留在原頁，讀完後可再試', async () => {
    const { assign, authorize } = stubDiscord();
    const { client } = await open();
    const address = pendingResponse();
    const identity = pendingResponse();
    authorize.mockImplementationOnce(() => address.promise);
    fireEvent.click(action('使用 Discord 登入'));
    await waitFor(() => {
      expect(authorize).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me', () => identity.promise));
    act(() => {
      void client.refetchQueries({ queryKey: ['identity', 'me'] });
    });
    address.resolve(HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize' }));
    await waitFor(() => {
      expect(action('取消').disabled).toBe(false);
    });
    expect(assign).not.toHaveBeenCalled();
    identity.resolve(problem(401, 'ACCESS_SESSION_REQUIRED'));
    await waitFor(() => {
      expect(action('使用 Discord 登入').disabled).toBe(false);
    });
    fireEvent.click(action('使用 Discord 登入'));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledOnce();
    });
  });

  it('訪客先看到提醒，取消回到原表單，繼續才前往 Discord', async () => {
    const { assign, authorize } = stubDiscord();
    const { post } = await open(true);
    fill('登入帳號', 'Maple156');
    fireEvent.click(action('使用 Discord 登入'));
    expect(screen.getByRole('dialog', { name: '使用 Discord 登入？' })).toBeTruthy();
    expect(
      screen.getByText('若登入其他帳號，你會離開目前的隊伍，訪客資料也不會保留。'),
    ).toBeTruthy();
    expect(authorize).not.toHaveBeenCalled();
    fireEvent.click(action('取消'));
    expect(screen.getByRole('dialog', { name: '快速登入' })).toBeTruthy();
    expect(field('登入帳號').value).toBe('Maple156');
    fireEvent.click(action('使用 Discord 登入'));
    fireEvent.click(action('前往 Discord'));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledOnce();
    });
    expect(authorize).toHaveBeenCalledOnce();
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    [
      'Discord 停用',
      () => problem(503, 'IDENTITY_DISCORD_UNAVAILABLE'),
      '暫時無法使用，請稍後再試。',
    ],
    ['連線中斷', () => HttpResponse.error(), '登入失敗，請再試一次。'],
    [
      '授權網址不屬於 Discord',
      () => HttpResponse.json({ authorize_url: 'https://discord.com.evil.com/' }),
      '登入失敗，請再試一次。',
    ],
  ])('%s時留在原頁顯示原因，再試一次會清掉', async (_, response, message) => {
    const { assign, authorize } = stubDiscord();
    authorize.mockImplementationOnce(response);
    await open();
    fireEvent.click(action('使用 Discord 登入'));
    expect((await screen.findByRole('alert')).textContent).toBe('Discord ' + message);
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
    fireEvent.click(action('使用 Discord 登入'));
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => {
      expect(assign).toHaveBeenCalledOnce();
    });
  });

  it('被限流時倒數結束前不能再前往 Discord，仍可用帳號登入', async () => {
    const { authorize } = stubDiscord();
    authorize.mockImplementationOnce(() => {
      const response = problem(429, 'REQUEST_RATE_LIMITED');
      response.headers.set('Retry-After', '30');
      return response;
    });
    await open();
    fireEvent.click(action('使用 Discord 登入'));
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: /秒後可重試/ })).disabled,
    ).toBe(true);
    await credentials();
    expect(authorize).toHaveBeenCalledOnce();
  });

  it('取得授權網址期間換了身分，就不離開目前的頁面', async () => {
    const { assign, authorize } = stubDiscord();
    const gate = pendingResponse();
    authorize.mockImplementationOnce(() => gate.promise);
    await open();
    fireEvent.click(action('使用 Discord 登入'));
    await waitFor(() => {
      expect(authorize).toHaveBeenCalledOnce();
    });
    server.use(http.get(base + '/me', () => HttpResponse.json(actualMember)));
    notifySessionChanged();
    await screen.findByRole('dialog', { name: '身分已變更' });
    gate.resolve(
      HttpResponse.json({ authorize_url: 'https://discord.com/oauth2/authorize?state=abc' }),
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
  });
});
