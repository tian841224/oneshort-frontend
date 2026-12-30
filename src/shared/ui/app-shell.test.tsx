import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api';
import { AppShell } from './app-shell';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('手機從聊天返回公會時保留所在頁面與草稿，再按公會才回列表', () => {
  vi.stubGlobal('innerWidth', 390);
  const onGuilds = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <AppShell
        section="公會"
        onGuilds={onGuilds}
        panel={({ visible }) => <input aria-label="聊天草稿" hidden={!visible} />}
      >
        <h1>公會首頁</h1>
      </AppShell>
    </QueryClientProvider>,
  );
  const chat = screen.getByRole('button', { name: '聊天' });
  const guilds = screen.getByRole('button', { name: '公會' });
  expect(guilds.getAttribute('aria-current')).toBe('page');
  expect(screen.queryByRole('textbox')).toBeNull();

  fireEvent.click(chat);
  expect(chat.getAttribute('aria-current')).toBe('page');
  fireEvent.change(screen.getByRole('textbox', { name: '聊天草稿' }), {
    target: { value: '今晚集合' },
  });
  fireEvent.click(guilds);
  expect(guilds.getAttribute('aria-current')).toBe('page');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(onGuilds).not.toHaveBeenCalled();

  fireEvent.click(chat);
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: '聊天草稿' }).value).toBe(
    '今晚集合',
  );
  fireEvent.click(guilds);
  expect(onGuilds).not.toHaveBeenCalled();
  fireEvent.click(guilds);
  expect(onGuilds).toHaveBeenCalledOnce();
});
