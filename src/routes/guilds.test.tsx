import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from '../mocks/server';
import { base, problem } from '../features/identity/fixtures';
import { button, openApp } from '../mocks/app';

afterEach(() => {
  vi.restoreAllMocks();
});

it('從主要導覽開啟公會，切換聊天再返回時保留公會分頁', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')),
    http.get(base + '/guilds', () => HttpResponse.json({ items: [], next_cursor: null })),
  );
  const { router } = await openApp('/me/parties');
  fireEvent.click(button('公會'));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/guilds');
  });
  await screen.findByRole('heading', { name: '探索公會' });
  expect(button('公會').getAttribute('aria-current')).toBe('page');
  fireEvent.click(button('聊天'));
  fireEvent.click(button('公會'));
  expect(router.state.location.pathname).toBe('/guilds');
  fireEvent.click(button('隊伍'));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/me/parties');
  });
});
