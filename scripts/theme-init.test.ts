import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function initialize() {
  const document = { documentElement: { dataset: { theme: '' } } };
  runInNewContext(readFileSync('public/theme-init.js', 'utf8'), { document, localStorage });
  return document.documentElement.dataset.theme;
}

it.each(['default', 'night', 'henesys', 'ellinia', 'orbis'])(
  '載入時套用已儲存的 %s 主題',
  (theme) => {
    localStorage.setItem('oneshort.theme', theme);
    expect(initialize()).toBe(theme);
  },
);

it.each([null, '', 'toString', 'night '])('沒有有效的紀錄（%s）時使用預設主題', (value) => {
  if (value !== null) localStorage.setItem('oneshort.theme', value);
  expect(initialize()).toBe('default');
});

it('瀏覽器拒絕讀取偏好時仍能載入預設主題', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('拒絕讀取', 'SecurityError');
  });
  expect(initialize()).toBe('default');
});
