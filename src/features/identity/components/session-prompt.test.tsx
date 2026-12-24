import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { server } from '../../../mocks/server';
import { api, createQueryClient, notifySessionChanged } from '../../../shared/api';
import { base, guest, problem, roles, serveMember } from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });

function show() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <IdentityProvider>
        <IdentityEntry />
      </IdentityProvider>
    </QueryClientProvider>,
  );
}

/** 任何功能的寫入都會經過同一個 API client，不必等會員限定的畫面完成才驗證。 */
function write() {
  return api.PUT('/me/pin', { body: { current_pin: '0123', pin: '1234' } }).catch(() => undefined);
}

function refuse(status: number, code: Parameters<typeof problem>[1]) {
  server.use(http.put(base + '/me/pin', () => problem(status, code)));
}

it('會員操作時登入已過期，開啟登入視窗並說明原因', async () => {
  const { change, state } = serveMember({ items: [roles.hoshino, roles.aoi] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: /星野凜/ }));
  change.mockImplementationOnce(() => {
    state.signedIn = false;
    return problem(401, 'ACCESS_SESSION_REQUIRED');
  });
  fireEvent.click(await screen.findByRole('button', { name: '切換青嵐' }));
  const dialog = within(await screen.findByRole('dialog', { name: '快速登入' }));
  expect(dialog.getByText('登入狀態已過期，請重新登入。').getAttribute('role')).toBe('status');
  expect(dialog.getByRole('button', { name: '訪客登入' })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  await screen.findByRole('button', { name: '登入' });
});

it('自行開啟登入視窗時不顯示原因', async () => {
  server.use(http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')));
  show();
  fireEvent.click(await screen.findByRole('button', { name: '登入' }));
  await screen.findByRole('dialog', { name: '快速登入' });
  expect(screen.queryByRole('status')).toBeNull();
});

it.each([
  ['身分已確認', false],
  ['身分正在重讀', true],
])('訪客使用會員功能且%s時，引導登入或註冊，取消後維持訪客身分', async (_, changed) => {
  server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
  refuse(403, 'ACCESS_MEMBER_REQUIRED');
  show();
  await screen.findByRole('button', { name: /雨音/ });
  if (changed) notifySessionChanged();
  await write();
  const dialog = within(await screen.findByRole('dialog', { name: '快速登入' }));
  dialog.getByText('這個功能需要會員身分，請登入或註冊。');
  expect(dialog.getByRole('tab', { name: '註冊' })).toBeTruthy();
  expect(dialog.queryByRole('button', { name: '訪客登入' })).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: '取消' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(button(/雨音/)).toBeTruthy();
});

it('會員限定的提示尚未出現時自行開啟登入，不會停在確認身分', async () => {
  server.use(
    http.get(base + '/me', () => HttpResponse.json(guest)),
    http.get(base + '/catalog/job-classes', () => HttpResponse.json({ items: [] })),
  );
  refuse(403, 'ACCESS_MEMBER_REQUIRED');
  show();
  fireEvent.click(await screen.findByRole('button', { name: /雨音/ }));
  await write();
  fireEvent.click(button('登入／成為會員'));
  const dialog = within(await screen.findByRole('dialog'));
  await dialog.findByRole('tab', { name: '註冊' });
});
