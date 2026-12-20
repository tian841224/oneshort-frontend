import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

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

// Vitest 未開 globals，Testing Library 偵測不到全域 afterEach，不會自動清除渲染結果。
afterEach(() => {
  cleanup();
});
