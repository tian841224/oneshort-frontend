import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routeTree } from '../routeTree.gen';

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(<RouterProvider router={router} />);
}

describe('首頁路由', () => {
  it('進入 / 時顯示站名標題', async () => {
    renderAt('/');

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('OneShort');
  });

  // 前一個測試渲染的 DOM 要在測試結束後清掉，後面的測試才不會查到殘留的元素。
  // 這個測試必須排在上面的渲染測試之後：同一檔的測試依序執行，單獨執行時驗不到清除。
  it('開始時看不到前一個測試渲染的畫面', () => {
    expect(document.body.childElementCount).toBe(0);
  });
});
