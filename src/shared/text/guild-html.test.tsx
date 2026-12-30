import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GuildHtml, sanitizeGuildHtml } from './index';

describe('公會富文字', () => {
  it('保留允許的格式和絕對網址，編輯與顯示使用相同規則', () => {
    const html =
      '<p><strong>集合</strong><br><a href="https://example.org/a?x=1&amp;b=2" rel="opener" target="_blank">說明</a></p><ul><li>帶水</li></ul>';
    const expected =
      '<p><strong>集合</strong><br><a href="https://example.org/a?x=1&amp;b=2" rel="nofollow noopener noreferrer">說明</a></p><ul><li>帶水</li></ul>';
    expect(sanitizeGuildHtml(html)).toBe(expected);
    const { container, rerender } = render(<GuildHtml html={html} />);
    expect(container.firstElementChild?.innerHTML).toBe(expected);
    expect(screen.getByRole('link').textContent).toBe('說明');
    rerender(<GuildHtml html="<p>改期</p>" />);
    expect(container.textContent).toBe('改期');
  });
  it('剔除嵌入內容、事件、樣式及不允許的屬性，不把文字還原成標籤', () => {
    expect(
      sanitizeGuildHtml(
        '<svg><a href="https://example.org">x</a></svg><script>no</script><img src=x onerror="bad()"><p data-bad="1" aria-label="x" style="color:red" onclick="bad()" href="https://example.org">&lt;b&gt;</p>',
      ),
    ).toBe('<p>&lt;b&gt;</p>');
  });
  it.each([
    'javascript:bad()',
    'java&#9;script:bad()',
    '/path',
    '//example.org',
    'data:text/html,oops',
    'mailto:me@example.org',
    'https://',
  ])('移除連結但留下文字 %s', (url) => {
    expect(sanitizeGuildHtml('<a href="' + url + '"><em>文字</em></a>')).toBe('<em>文字</em>');
  });
});
