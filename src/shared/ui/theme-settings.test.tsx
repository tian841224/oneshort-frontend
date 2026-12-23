import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import pageHtml from '../../../index.html?raw';
import { ThemeSettings } from './theme-settings';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function openThemes() {
  press('設定');
}

it('在頁首同步載入同源的主題腳本', () => {
  const page = new DOMParser().parseFromString(pageHtml, 'text/html');
  expect(
    page.head.querySelector('script[src="/theme-init.js"]:not([async],[defer],[type])'),
  ).not.toBeNull();
});

it('開啟設定就能選五款主題，只有選取的主題打勾', () => {
  document.documentElement.dataset.theme = 'orbis';
  render(<ThemeSettings />);
  expect(screen.queryByRole('radio')).toBeNull();
  press('設定');
  const panel = screen.getByRole('dialog', { name: '設定' });
  expect(screen.getAllByRole('radio').map((option) => option.parentElement?.textContent)).toEqual([
    '預設',
    '星夜藍紫',
    '弓箭手村',
    '魔法森林',
    '天空之城',
  ]);
  expect(screen.queryByText('偏好')).toBeNull();
  const marked = Array.from(panel.querySelectorAll('label')).filter((row) =>
    row.querySelector('svg'),
  );
  expect(marked.map((row) => row.textContent)).toEqual(['天空之城']);
  fireEvent.click(screen.getByRole('radio', { name: '預設' }));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(screen.getByRole('dialog', { name: '設定' })).toBe(panel);
});

it('沒有改選也能儲存並關閉，維持原本的主題', () => {
  document.documentElement.dataset.theme = 'henesys';
  render(<ThemeSettings />);
  openThemes();
  press('儲存');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.documentElement.dataset.theme).toBe('henesys');
  expect(localStorage.getItem('oneshort.theme')).toBe('henesys');
});

it.each([
  ['預設', 'default'],
  ['星夜藍紫', 'night'],
  ['弓箭手村', 'henesys'],
  ['魔法森林', 'ellinia'],
  ['天空之城', 'orbis'],
])('立即預覽「%s」，儲存後關閉並在下次開啟時選中', (name, value) => {
  render(<ThemeSettings />);
  openThemes();
  fireEvent.click(screen.getByRole('radio', { name: '星夜藍紫' }));
  fireEvent.click(screen.getByRole('radio', { name }));
  expect(document.documentElement.dataset.theme).toBe(value);
  expect(localStorage.getItem('oneshort.theme')).toBeNull();
  press('儲存');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.documentElement.dataset.theme).toBe(value);
  expect(localStorage.getItem('oneshort.theme')).toBe(value);
  openThemes();
  expect(screen.getByRole('radio', { checked: true, name })).toBeDefined();
});

it.each(['取消', '關閉'])('按「%s」回到開啟前的主題，保留原有紀錄', (action) => {
  document.documentElement.dataset.theme = 'orbis';
  localStorage.setItem('oneshort.theme', 'orbis');
  render(<ThemeSettings />);
  openThemes();
  fireEvent.click(screen.getByRole('radio', { name: '魔法森林' }));
  expect(document.documentElement.dataset.theme).toBe('ellinia');
  press(action);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.documentElement.dataset.theme).toBe('orbis');
  expect(localStorage.getItem('oneshort.theme')).toBe('orbis');
});

it('預覽期間卸載設定元件也會還原', () => {
  const { unmount } = render(<ThemeSettings />);
  openThemes();
  fireEvent.click(screen.getByRole('radio', { name: '弓箭手村' }));
  unmount();
  expect(document.documentElement.dataset.theme).toBe('default');
});

it('瀏覽器點擊時未自動聚焦，關閉主題後仍回到設定按鈕', () => {
  render(<ThemeSettings />);
  openThemes();
  press('關閉');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '設定' }));
});

it('瀏覽器拒絕儲存時關閉視窗並退回預設主題', () => {
  document.documentElement.dataset.theme = 'orbis';
  render(<ThemeSettings />);
  openThemes();
  fireEvent.click(screen.getByRole('radio', { name: '星夜藍紫' }));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('拒絕儲存', 'SecurityError');
  });
  press('儲存');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.documentElement.dataset.theme).toBe('default');
});

it('離線時停用儲存，仍可取消', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  render(<ThemeSettings />);
  openThemes();
  expect(screen.getByRole('button', { name: '儲存' }).hasAttribute('disabled')).toBe(true);
  press('取消');
  expect(screen.queryByRole('dialog')).toBeNull();
});
