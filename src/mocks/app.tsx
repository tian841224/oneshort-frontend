import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { routeTree } from '../routeTree.gen';
import { createQueryClient } from '../shared/api';

/** 從網址開啟整個網站，經過真實的路由與版面。 */
export async function openApp(path = '/') {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  const client = createQueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, client, ...view };
}

/** 內容不完整時，Safari 的 response.json() 丟出 DOMException，不是 SyntaxError 的實例。 */
export function readLikeSafari() {
  vi.spyOn(Response.prototype, 'json').mockImplementation(async function (this: Response) {
    const text = await this.text();
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new DOMException('The string did not match the expected pattern.', 'SyntaxError');
    }
  });
}

export function setWidth(width: number) {
  act(() => {
    window.innerWidth = width;
    window.dispatchEvent(new Event('resize'));
  });
}

export function advance(ms: number) {
  return act(() => vi.advanceTimersByTimeAsync(ms));
}

export function button(name: string | RegExp) {
  return screen.getByRole<HTMLButtonElement>('button', { name });
}

export function dialog(name: string) {
  return within(screen.getByRole('dialog', { name }));
}
