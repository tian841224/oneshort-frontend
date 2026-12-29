import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { FakeSocket } from './mocks/fake-socket';

// jsdom 沒有 Web Locks。跨分頁的互斥由端對端測試驗證。
if (typeof navigator !== 'undefined' && !('locks' in navigator)) {
  Object.assign(navigator, {
    locks: {
      request: (_name: string, _options: LockOptions, run: (lock: object) => Promise<unknown>) =>
        run({}),
    },
  });
}

// jsdom 缺少原生對話框方法。焦點限制、鍵盤與背景互動由瀏覽器測試驗證。
if (typeof HTMLDialogElement !== 'undefined' && !('showModal' in HTMLDialogElement.prototype)) {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
}

// jsdom 沒有排版。捲動後是否看得見由瀏覽器測試驗證。
if (typeof Element !== 'undefined' && !('scrollIntoView' in Element.prototype)) {
  Object.assign(Element.prototype, { scrollIntoView: () => undefined });
}

// jsdom 沒有排版，不會有尺寸變動。
if (typeof window !== 'undefined' && !('ResizeObserver' in window)) {
  Object.assign(window, {
    ResizeObserver: function ResizeObserver() {
      return {
        observe: () => undefined,
        unobserve: () => undefined,
        disconnect: () => undefined,
      };
    },
  });
}

// 測試一律不建立真正的即時連線。每個測試前替換，才能蓋過 MSW 載入時安裝的攔截器。
beforeEach(() => {
  FakeSocket.opened = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});

// Vitest 未開 globals，Testing Library 偵測不到全域 afterEach，不會自動清除渲染結果。
afterEach(() => {
  cleanup();
});
