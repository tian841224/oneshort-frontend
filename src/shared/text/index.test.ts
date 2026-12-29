import { describe, expect, it } from 'vitest';
import { guildHtml, guildText } from './index';

describe('公會介紹', () => {
  it('保留純文字換行與標籤字面值，特殊符號只編碼一次', () => {
    const raw = '小隊 & <b>\n\n新手 > 100，&lt;';
    const html = guildHtml(raw);
    expect(html).toBe('小隊 &amp; &lt;b&gt;<br><br>新手 &gt; 100，&amp;lt;');
    expect(guildText(html)).toBe(raw);
  });
  it('舊格式只保留可讀文字，段落換行，沒有網址、事件屬性或腳本內容', () => {
    expect(
      guildText(
        '<p><strong>菇菇</strong></p><p><a href="javascript:bad()">報到</a><br />集合</p><img src=x onerror="bad()"><script>bad()</script><svg onload="bad()"></svg>',
      ),
    ).toBe('菇菇\n報到\n集合');
    expect(guildText(null)).toBe('');
  });
});
