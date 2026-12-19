import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest 未開 globals，Testing Library 偵測不到全域 afterEach，不會自動清除渲染結果。
afterEach(() => {
  cleanup();
});
