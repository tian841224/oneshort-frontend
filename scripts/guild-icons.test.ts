import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { server } from '../src/mocks/server';
import { readIcon } from '../src/features/guild/api';
import { guildIcon, guildIcons } from '../src/features/guild/icons';
import { readStaticFile } from '../src/shared/api';

it('依檔案內容的版本對應每一款內建圖示，未知版本與未指定皆使用預設盾徽', () => {
  expect(guildIcons).toHaveLength(33);
  expect(guildIcon(null).src).toContain('guild-default.png');
  expect(guildIcon('unknown')).toBe(guildIcon(null));
  for (let i = 1; i <= 32; i++) {
    const file = 'guild-' + String(i).padStart(2, '0') + '.png';
    const version = createHash('sha256')
      .update(readFileSync('src/features/guild/icons/' + file))
      .digest('hex');
    expect(guildIcon(version).src).toContain(file);
    expect(guildIcon(version)).toBe(guildIcons[i]);
  }
});

it('只讀取指定的站內圖檔並以不含前綴的 Base64 送出，讀取失敗不當成清除', async () => {
  const src = guildIcons[1]?.src;
  if (!src) throw new Error('缺少公會圖示');
  server.use(
    http.get('*/guild-01.png', () =>
      HttpResponse.arrayBuffer(new Uint8Array([255, 65, 66, 67]).buffer),
    ),
  );
  expect(await readIcon(src)).toBe('/0FCQw==');
  server.use(http.get('*/guild-01.png', () => new HttpResponse(null, { status: 404 })));
  await expect(readIcon(src)).rejects.toThrow();
});

it('讀取內建圖示只允許同源，禁止跟隨轉址', async () => {
  const src = guildIcons[1]?.src;
  if (!src) throw new Error('缺少公會圖示');
  const download = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
  try {
    expect(await readIcon(src)).toBe('AQID');
    expect(download).toHaveBeenCalledExactlyOnceWith(
      new URL(src, location.origin),
      expect.objectContaining({
        mode: 'same-origin',
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      }),
    );
  } finally {
    download.mockRestore();
  }
});

it('拒絕站內與站外未列入清單的圖檔，不發出請求', async () => {
  const download = vi.fn(() => new HttpResponse(null, { status: 404 }));
  server.use(http.get('*/unknown.png', download));
  for (const src of ['/unknown.png', 'https://example.invalid/unknown.png']) {
    await expect(readIcon(src)).rejects.toThrow('未知的公會圖示');
  }
  expect(download).not.toHaveBeenCalled();
});

it('共用靜態檔案讀取器在送出請求前拒絕站外網址', async () => {
  const download = vi.fn(() => new HttpResponse(null, { status: 404 }));
  server.use(http.get('https://example.invalid/guild-01.png', download));
  await expect(readStaticFile('https://example.invalid/guild-01.png')).rejects.toThrow(
    '靜態檔案必須與網站同源',
  );
  expect(download).not.toHaveBeenCalled();
});
