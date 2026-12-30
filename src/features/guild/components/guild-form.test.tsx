import { focusManager, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { server } from '../../../mocks/server';
import { createQueryClient, sessionEventSettled } from '../../../shared/api';
import { useMe } from '../../identity';
import { problem } from '../../identity/fixtures';
import type { GuildDetail } from '../api';
import { GuildForm } from './guild-form';

const url = 'http://localhost:8080/api/v3';
const guild: GuildDetail = {
  id: '69a97636-a779-49b4-b528-12c96f411111',
  name: '弓箭手村',
  description_html: '這是&lt;b&gt;',
  icon_version: 'unknown',
  member_count: 15,
  capacity: 20,
  min_level: 12,
  my_role: 'LEADER',
  officers: [],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  created_by: null,
  join_mode: 'PASSWORD',
};

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });

async function submit(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

async function open(initial?: GuildDetail, inline = false) {
  const client = createQueryClient();
  const accountId = 'account';
  const handlers = { onClose: vi.fn(), onCreated: vi.fn(), onDisbanded: vi.fn() };
  server.use(
    http.get(url + '/me', () => HttpResponse.json({ account: { id: accountId, kind: 'MEMBER' } })),
  );
  function Page({
    detail,
    disabled,
    recovery,
  }: {
    detail: GuildDetail | undefined;
    disabled: boolean;
    recovery: boolean;
  }) {
    const { data } = useMe();
    useQuery({
      queryKey: ['guild', 'mine', accountId],
      queryFn: () => (detail ? [{ ...detail, joined_at: detail.created_at }] : []),
    });
    useQuery({
      queryKey: ['guild', 'detail', detail?.id, accountId],
      queryFn: () => detail ?? null,
      enabled: !!detail,
    });
    return (
      data && (
        <GuildForm
          onClose={handlers.onClose}
          accountId={accountId}
          disabled={disabled}
          inline={inline}
          recovery={recovery && <button type="button">重試</button>}
          {...(detail
            ? { guild: detail, onDisbanded: handlers.onDisbanded }
            : { onCreated: handlers.onCreated })}
        />
      )
    );
  }
  function frame(detail?: GuildDetail, disabled = false, recovery = false) {
    return (
      <QueryClientProvider client={client}>
        <Page detail={detail} disabled={disabled} recovery={recovery} />
      </QueryClientProvider>
    );
  }
  const view = render(frame(initial));
  await screen.findByRole(inline && initial ? 'form' : 'dialog', {
    name: initial ? '公會設定' : '建立公會',
  });
  return {
    ...handlers,
    client,
    refresh: (detail: GuildDetail, disabled = false, recovery = false) => {
      view.rerender(frame(detail, disabled, recovery));
    },
  };
}

it('設定分頁直接顯示具名表單，儲存只送變更的欄位', async () => {
  const patch = vi.fn<(body: unknown) => void>();
  server.use(
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
      patch(await request.json());
      return HttpResponse.json(guild);
    }),
  );
  const { onClose } = await open(guild, true);
  const form = within(screen.getByRole('form', { name: '公會設定' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  form.getByRole('heading', { name: '公會設定' });
  expect(form.getByRole<HTMLButtonElement>('button', { name: '儲存' }).disabled).toBe(true);
  fill('公會名稱', '水世界');
  await submit('儲存');
  await waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
  expect(patch).toHaveBeenCalledExactlyOnceWith({ name: '水世界' });
});

it('設定分頁改選需審核後清除密碼，送出只更新加入方式', async () => {
  const patch = vi.fn<(body: unknown) => void>();
  server.use(
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
      patch(await request.json());
      return HttpResponse.json(guild);
    }),
  );
  const { onClose } = await open(guild, true);
  const mode = screen.getByRole<HTMLSelectElement>('combobox', { name: '加入方式' });
  expect(mode.value).toBe('PASSWORD');
  fill('公會密碼', 'maple');
  fireEvent.change(mode, { target: { value: 'OPEN' } });
  expect(screen.queryByLabelText('公會密碼')).toBeNull();
  fireEvent.change(mode, { target: { value: 'PASSWORD' } });
  expect(input('公會密碼').value).toBe('');
  fireEvent.change(mode, { target: { value: 'APPROVAL' } });
  await submit('儲存');
  await waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
  expect(patch).toHaveBeenCalledExactlyOnceWith({ join_mode: 'APPROVAL' });
});

it('設定分頁選圖及返回解散確認都保留草稿並歸還焦點，取消不送出', async () => {
  const write = vi.fn(() => HttpResponse.error());
  server.use(
    http.patch(url + '/guilds/' + guild.id, write),
    http.delete(url + '/guilds/' + guild.id, write),
  );
  const { onClose } = await open(guild, true);
  fill('公會名稱', '水世界');
  button('選擇圖示').focus();
  fireEvent.click(button('選擇圖示'));
  screen.getByRole('dialog', { name: '選擇公會圖示' });
  fireEvent.click(button('公會圖示 1'));
  expect(document.activeElement).toBe(button('選擇圖示'));
  expect(input('公會名稱').value).toBe('水世界');
  button('解散公會').focus();
  fireEvent.click(button('解散公會'));
  const confirm = within(screen.getByRole('dialog', { name: '解散公會' }));
  confirm.getByText('所有成員都會離會，公會的隊伍也會關閉，而且無法復原。');
  fireEvent.click(confirm.getByRole('button', { name: '返回' }));
  expect(document.activeElement).toBe(button('解散公會'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(input('公會名稱').value).toBe('水世界');
  expect(screen.getByRole('img', { name: '公會圖示' }).getAttribute('src')).toContain(
    'guild-01.png',
  );
  fireEvent.click(button('取消'));
  expect(onClose).toHaveBeenCalledOnce();
  expect(write).not.toHaveBeenCalled();
});

it('設定分頁重讀失敗時只在視窗提供重試，確認失去會長資格後清除草稿', async () => {
  const { refresh } = await open(guild, true);
  fill('公會名稱', '水世界');
  refresh(guild, true, true);
  within(screen.getByRole('dialog', { name: '公會設定' })).getByRole('button', { name: '重試' });
  expect(screen.queryByDisplayValue('水世界')).toBeNull();
  refresh({ ...guild, my_role: 'OFFICER' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('form', { name: '公會設定' })).toBeNull();
  expect(screen.queryByDisplayValue('水世界')).toBeNull();
  expect(screen.queryByRole('button', { name: '儲存' })).toBeNull();
  expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
  refresh(guild);
  expect(input('公會名稱').value).toBe('弓箭手村');
  expect(button('儲存').disabled).toBe(true);
});

it('背景身分重讀失敗並因失焦而暫停時，送出不占用另一分頁登出所需的鎖', async () => {
  const { client } = await open();
  fill('公會名稱', '月光');
  const lock = vi.spyOn(navigator.locks, 'request');
  const send = vi.fn(() => HttpResponse.json(guild));
  server.use(
    http.get(url + '/me', () => problem(503, 'SYSTEM_INTERNAL_ERROR'), { once: true }),
    http.post(url + '/guilds', send),
  );
  try {
    focusManager.setFocused(false);
    void client.invalidateQueries({ queryKey: ['identity', 'me'] });
    await waitFor(() => {
      expect(client.getQueryState(['identity', 'me'])?.fetchFailureCount).toBe(1);
    });
    await submit('建立公會');
    await waitFor(
      () => {
        expect(client.getQueryState(['identity', 'me'])?.fetchStatus).toBe('paused');
      },
      { timeout: 2500 },
    );
    expect(lock).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  } finally {
    lock.mockRestore();
    await client.cancelQueries();
    focusManager.setFocused(undefined);
  }
});

it('即時標示欄位錯誤，改選審核後不送密碼、不送預設圖示及額外限制', async () => {
  const posted = vi.fn<(body: unknown) => void>();
  server.use(
    http.post(url + '/guilds', async ({ request }) => {
      posted(await request.json());
      return HttpResponse.json(guild, { status: 201 });
    }),
  );
  const { onCreated } = await open();
  expect(button('建立公會').disabled).toBe(true);
  fill('公會名稱', '    ');
  await screen.findByText('請填寫公會名稱。');
  fill('公會名稱', '樹'.repeat(65));
  await screen.findByText('公會名稱最多 64 字。');
  fill('公會名稱', '神木村');
  fill('公會介紹', '🍁'.repeat(2001));
  await screen.findByText('公會介紹最多 2000 字。');
  fill('公會介紹', '<b>');
  fireEvent.click(button('密碼'));
  expect(button('建立公會').disabled).toBe(true);
  fill('公會密碼', 'a'.repeat(21));
  await screen.findByText('公會密碼最多 20 字。');
  fireEvent.click(button('審核'));
  expect(screen.queryByLabelText('公會密碼')).toBeNull();
  await submit('建立公會');
  await waitFor(() => {
    expect(onCreated).toHaveBeenCalledWith(guild.id);
  });
  expect(posted).toHaveBeenCalledExactlyOnceWith({
    name: '神木村',
    description_html: '&lt;b&gt;',
    join_mode: 'APPROVAL',
  });
});

it('選圖後保留表單，關閉、Esc、返回均不改選取，改回盾徽才送 null', async () => {
  const patch = vi.fn<(body: unknown) => void>();
  server.use(
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
      patch(await request.json());
      return HttpResponse.json(guild);
    }),
  );
  const { onClose } = await open(guild);
  expect(input('公會密碼').value).toBe('');
  expect(input('公會介紹').value).toBe('這是<b>');
  fill('公會名稱', '勇士之村');
  fireEvent.click(button('選擇圖示'));
  expect(screen.getAllByRole('button', { name: /^公會圖示 \d+$/ })).toHaveLength(32);
  expect(button('公會圖示 1').querySelector('img')?.getAttribute('referrerpolicy')).toBe(
    'no-referrer',
  );
  expect(button('預設盾徽').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(button('公會圖示 13'));
  const chosen = screen.getByRole('img', { name: '公會圖示' }).getAttribute('src');
  for (const close of ['返回', '關閉', 'Esc']) {
    fireEvent.click(button('選擇圖示'));
    expect(button('公會圖示 13').getAttribute('aria-pressed')).toBe('true');
    if (close === 'Esc') fireEvent(screen.getByRole('dialog'), new Event('cancel'));
    else fireEvent.click(button(close));
    expect(screen.getByRole('img', { name: '公會圖示' }).getAttribute('src')).toBe(chosen);
  }
  fireEvent.click(button('選擇圖示'));
  fireEvent.click(button('預設盾徽'));
  expect(input('公會名稱').value).toBe('勇士之村');
  await submit('儲存');
  await waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
  expect(patch).toHaveBeenCalledExactlyOnceWith({ name: '勇士之村', icon_base64: null });
});

it('後端拒絕過長的介紹後保留原文，清空只送該欄，不覆寫舊圖、密碼或其他設定', async () => {
  const patch = vi.fn<(body: unknown) => Response>(() => HttpResponse.json(guild));
  patch.mockImplementationOnce(() =>
    HttpResponse.json(
      {
        code: 'GUILD_INVALID',
        errors: [
          { field: 'description_html', code: 'GUILD_INVALID', message: '公會介紹不能超過 4000 字' },
        ],
      },
      { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
    ),
  );
  server.use(
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => patch(await request.json())),
  );
  const { onClose } = await open(guild);
  fill('公會介紹', '&'.repeat(900));
  await submit('儲存');
  await screen.findByText('公會介紹不能超過 4000 字');
  expect(input('公會介紹').value).toBe('&'.repeat(900));
  expect(input('公會介紹').getAttribute('aria-invalid')).toBe('true');
  fill('公會介紹', '');
  await submit('儲存');
  await waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
  expect(patch).toHaveBeenLastCalledWith({ description_html: null });
});

it.each([
  ['連線中斷', () => HttpResponse.error()],
  [
    '回應本文中斷',
    () =>
      new HttpResponse('{"id":', { status: 201, headers: { 'Content-Type': 'application/json' } }),
  ],
  ['回應沒有內容', () => new HttpResponse(null, { status: 201 })],
  ['回應只含公會編號', () => HttpResponse.json({ id: guild.id }, { status: 201 })],
] as const)('建立時%s，原樣核對同一把鍵，密碼不放進快取', async (_, lost) => {
  const sent: { body: unknown; key: string | null }[] = [];
  server.use(
    http.post(url + '/guilds', async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      return sent.length === 1 ? lost() : HttpResponse.json(guild, { status: 201 });
    }),
  );
  const { onCreated, client } = await open();
  fill('公會名稱', '弓箭手村');
  fireEvent.click(button('密碼'));
  fill('公會密碼', 'secret123');
  await submit('建立公會');
  await screen.findByRole('button', { name: '核對結果' });
  expect(input('公會名稱').matches(':disabled')).toBe(true);
  expect(onCreated).not.toHaveBeenCalled();
  await submit('核對結果');
  await waitFor(() => {
    expect(onCreated).toHaveBeenCalledOnce();
  });
  expect(sent).toHaveLength(2);
  expect(sent[0]?.key).toBeTruthy();
  expect(sent[0]?.body).toEqual({ name: '弓箭手村', join_mode: 'PASSWORD', password: 'secret123' });
  expect(sent[0]).toEqual(sent[1]);
  expect(
    JSON.stringify(
      client
        .getMutationCache()
        .getAll()
        .map(({ state }) => state.variables),
    ),
  ).not.toContain('secret123');
});

it('更新公會收到缺少職務欄位的成功回應，保留原請求和鍵直到核對完成', async () => {
  const sent: { body: unknown; key: string | null }[] = [];
  server.use(
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      return HttpResponse.json({
        ...guild,
        name: '水世界',
        my_role: sent.length === 1 ? undefined : 'LEADER',
      });
    }),
  );
  const { onClose } = await open(guild);
  fill('公會名稱', '水世界');
  await submit('儲存');
  await screen.findByRole('button', { name: '核對結果' });
  expect(input('公會名稱').matches(':disabled')).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  await submit('核對結果');
  await waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
  expect(sent).toHaveLength(2);
  expect(sent[0]?.key).toBeTruthy();
  expect(sent[0]?.body).toEqual({ name: '水世界' });
  expect(sent[1]).toEqual(sent[0]);
});

it.each(['OPEN', 'APPROVAL'] as const)(
  '從 %s 改用密碼加入時不可留空，填寫後只送加入方式與密碼',
  async (mode) => {
    const patch = vi.fn<(body: unknown) => void>();
    server.use(
      http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
        patch(await request.json());
        return HttpResponse.json(guild);
      }),
    );
    const { onClose } = await open({ ...guild, join_mode: mode });
    fireEvent.click(button('密碼'));
    expect(input('公會密碼').value).toBe('');
    expect(button('儲存').disabled).toBe(true);
    fill('公會密碼', 'maple');
    await submit('儲存');
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce();
    });
    expect(patch).toHaveBeenCalledExactlyOnceWith({ join_mode: 'PASSWORD', password: 'maple' });
  },
);

it('解散須再次確認，返回保留草稿，確認視窗中失去會長資格會卸載設定與解散視窗', async () => {
  const { refresh } = await open(guild);
  fill('公會名稱', '水世界');
  const disband = button('解散公會');
  expect(disband.type).toBe('button');
  expect(disband.dataset.slot).toBe('button');
  fireEvent.click(disband);
  expect(button('解散公會').type).toBe('submit');
  screen.getByText('所有成員都會離會，公會的隊伍也會關閉，而且無法復原。');
  screen.getByText('弓箭手村');
  screen.getByText('15 位');
  fireEvent.click(button('返回'));
  expect(input('公會名稱').value).toBe('水世界');
  fireEvent.click(button('解散公會'));
  refresh({ ...guild, my_role: 'OFFICER' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByLabelText('公會名稱')).toBeNull();
  expect(screen.queryByRole('button', { name: '儲存' })).toBeNull();
  expect(screen.queryByRole('button', { name: '解散公會' })).toBeNull();
  expect(screen.queryByRole('button', { name: '取消' })).toBeNull();
});

it('解散確認才刪除指定公會，送出期間不可取消或重送', async () => {
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const deleted = vi.fn();
  server.use(
    http.delete(url + '/guilds/' + guild.id, async ({ request }) => {
      deleted(request.headers.get('Idempotency-Key'));
      await gate;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { onDisbanded, refresh } = await open(guild);
  fireEvent.click(button('解散公會'));
  expect(deleted).not.toHaveBeenCalled();
  await submit('解散公會');
  await waitFor(() => {
    expect(deleted).toHaveBeenCalledExactlyOnceWith(expect.any(String));
  });
  expect(button('返回').disabled).toBe(true);
  expect(button('關閉').disabled).toBe(true);
  refresh(guild, true);
  finish();
  await waitFor(() => {
    expect(onDisbanded).toHaveBeenCalledOnce();
  });
});

it('圖示讀取失敗時不送出，重試只送選到的圖示，後端拒絕時保留畫面', async () => {
  const patch = vi.fn<(body: unknown) => void>();
  server.use(
    http.get('*/guild-01.png', () => new HttpResponse(null, { status: 404 })),
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
      patch(await request.json());
      return HttpResponse.json(
        { code: 'MEDIA_IMAGE_UNREADABLE', detail: '無法讀取圖片' },
        {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      );
    }),
  );
  const { onClose } = await open(guild);
  fireEvent.click(button('選擇圖示'));
  fireEvent.click(button('公會圖示 1'));
  await submit('儲存');
  await screen.findByText('無法讀取公會圖示，請重試。');
  expect(patch).not.toHaveBeenCalled();
  server.use(
    http.get('*/guild-01.png', () => HttpResponse.arrayBuffer(new Uint8Array([1, 2, 3]).buffer)),
  );
  await submit('儲存');
  await screen.findByRole('alert');
  expect(patch).toHaveBeenCalledExactlyOnceWith({ icon_base64: 'AQID' });
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('img', { name: '公會圖示' }).getAttribute('src')).toContain(
    'guild-01.png',
  );
});

it.each(['建立公會', '儲存', '解散公會', '核對結果'])(
  '尚未收到換人通知時，%s 前若目前登入的會員已換人就不送出',
  async (action) => {
    const write = vi.fn(() => HttpResponse.error());
    server.use(
      http.post(url + '/guilds', write),
      http.patch(url + '/guilds/' + guild.id, write),
      http.delete(url + '/guilds/' + guild.id, write),
    );
    const editing = action === '儲存' || action === '解散公會';
    const { client } = await open(editing ? guild : undefined);
    fill('公會名稱', '水世界');
    if (action === '解散公會') fireEvent.click(button(action));
    if (action === '核對結果') {
      await submit('建立公會');
      await screen.findByRole('button', { name: action });
      expect(write).toHaveBeenCalledOnce();
      write.mockClear();
    }
    server.use(
      http.get(url + '/me', () => HttpResponse.json({ account: { id: 'other', kind: 'MEMBER' } })),
    );
    await submit(action);
    expect((await screen.findByRole('alert')).textContent).toBe(
      '無法確認目前的帳號，請重新整理後再試。',
    );
    expect(client.getQueryData(['identity', 'me'])).toMatchObject({ account: { id: 'other' } });
    await sessionEventSettled();
    expect(write).not.toHaveBeenCalled();
  },
);

it('選圖建立後回應中斷，即使圖檔已無法讀取，仍以原圖與原請求核對', async () => {
  const read = vi.fn(() => HttpResponse.arrayBuffer(new Uint8Array([1, 2, 3]).buffer));
  const sent: { body: unknown; key: string | null }[] = [];
  server.use(
    http.get('*/guild-01.png', read),
    http.post(url + '/guilds', async ({ request }) => {
      sent.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      return sent.length === 1 ? HttpResponse.error() : HttpResponse.json(guild, { status: 201 });
    }),
  );
  const { onCreated } = await open();
  fill('公會名稱', '水世界');
  fireEvent.click(button('選擇圖示'));
  fireEvent.click(button('公會圖示 1'));
  await submit('建立公會');
  await screen.findByRole('button', { name: '核對結果' });
  expect(sent[0]?.body).toEqual({ name: '水世界', join_mode: 'OPEN', icon_base64: 'AQID' });
  expect(sent[0]?.key).toBeTruthy();
  const missing = vi.fn(() => new HttpResponse(null, { status: 404 }));
  server.use(http.get('*/guild-01.png', missing));
  await submit('核對結果');
  await waitFor(() => {
    expect(onCreated).toHaveBeenCalledWith(guild.id);
  });
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(missing).not.toHaveBeenCalled();
});

it('既有段落還原後多出換行，未修改介紹仍可改名，實際改動介紹才檢查長度', async () => {
  const patch = vi.fn<(body: unknown) => void>();
  server.use(
    http.patch(url + '/guilds/' + guild.id, async ({ request }) => {
      patch(await request.json());
      return HttpResponse.json(guild);
    }),
  );
  const paragraph = '楓'.repeat(1000);
  const { onClose } = await open({
    ...guild,
    description_html: '<p>' + paragraph + '</p><p>' + paragraph + '</p>',
  });
  const original = paragraph + '\n' + paragraph;
  expect(input('公會介紹').value).toBe(original);
  fill('公會名稱', '水世界');
  expect(button('儲存').disabled).toBe(false);
  fill('公會介紹', original + '新');
  await screen.findByText('公會介紹最多 2000 字。');
  expect(button('儲存').disabled).toBe(true);
  fill('公會介紹', original);
  await submit('儲存');
  await waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
  expect(patch).toHaveBeenCalledExactlyOnceWith({ name: '水世界' });
});

it('限流期限內不重送，倒數結束後保留名稱並允許再送', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const post = vi.fn(() =>
      HttpResponse.json(
        { code: 'REQUEST_RATE_LIMITED' },
        {
          status: 429,
          headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '10' },
        },
      ),
    );
    server.use(http.post(url + '/guilds', post));
    await open();
    fill('公會名稱', '雲端');
    await submit('建立公會');
    await screen.findByText('操作太頻繁，請稍後再試');
    await waitFor(() => {
      expect(button(/秒後可重試/).disabled).toBe(true);
    });
    await act(() => vi.advanceTimersByTimeAsync(11000));
    expect(input('公會名稱').value).toBe('雲端');
    expect(button('建立公會').disabled).toBe(false);
    expect(post).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
