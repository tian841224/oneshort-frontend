// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Manifest } from 'vite';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkBudget,
  checkDeferredPackages,
  homeJavaScriptSize,
  sizeReport,
} from './check-size.ts';

describe('首頁 JavaScript 大小預算', () => {
  it.each([199_999, 200_000])('gzip 後 %i 位元組在 200 KB 上限內時通過', (bytes) => {
    expect(() => {
      checkBudget(bytes);
    }).not.toThrow();
  });

  it('gzip 後 200,001 位元組超過上限時失敗，列出實際大小', () => {
    expect(() => {
      checkBudget(200_001);
    }).toThrow(`${sizeReport(200_001)}，超過上限 200000 位元組`);
  });

  it('報告列出實際大小', () => {
    expect(sizeReport(123_456)).toBe('首頁 JavaScript 經 gzip 後共 123456 位元組');
  });
});

describe('首頁首次載入的 JavaScript', () => {
  const themeScript = '<script src="/theme-init.js"></script>';
  const entryScript = '<script type="module" crossorigin src="/assets/main.js"></script>';
  const html = themeScript + entryScript;
  const home = 'src/routes/index.tsx?tsr-split=component';
  const admin = 'src/routes/admin.tsx?tsr-split=component';
  const manifest: Manifest = {
    'index.html': {
      file: 'assets/main.js',
      imports: ['shared'],
      dynamicImports: [admin, home],
      css: ['assets/style.css'],
      assets: ['assets/font.woff2'],
    },
    [home]: { file: 'assets/home.js', imports: ['index.html', 'shared', 'lobby'] },
    [admin]: { file: 'assets/admin.js' },
    shared: { file: 'assets/shared.js' },
    lobby: { file: 'assets/lobby.js', imports: ['icon'] },
    icon: { file: 'assets/icon.js' },
  };
  let dist: string;

  beforeEach(() => {
    dist = mkdtempSync(join(tmpdir(), 'check-size-'));
    mkdirSync(join(dist, '.vite'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, '.vite/manifest.json'), JSON.stringify(manifest));
    writeFileSync(join(dist, 'index.html'), html);
    writeFileSync(join(dist, 'theme-init.js'), 'a');
    writeFileSync(join(dist, 'assets/main.js'), 'ab');
    writeFileSync(join(dist, 'assets/home.js'), 'abc');
    writeFileSync(join(dist, 'assets/shared.js'), 'abcd');
    writeFileSync(join(dist, 'assets/lobby.js'), 'abcde');
    writeFileSync(join(dist, 'assets/icon.js'), 'abcdef');
    return () => {
      rmSync(dist, { recursive: true });
    };
  });

  it('逐檔 gzip 主題、啟動檔、首頁及各層靜態依賴，共用檔只算一次，不含後台、樣式與字型', () => {
    expect(homeJavaScriptSize(dist)).toBe(21 + 22 + 23 + 24 + 25 + 26);
  });

  it('計入首頁直接載入的額外同源腳本，不重算相同檔案或計入註解內的標籤', () => {
    writeFileSync(join(dist, 'extra.js'), 'abcdefg');
    writeFileSync(
      join(dist, 'index.html'),
      `${html}
      <!-- <script src="/unused.js"></script> -->
      <script defer src='/extra.js'></script>
      <script src="./extra.js"></script>`,
    );
    expect(homeJavaScriptSize(dist)).toBe(141 + 27);
  });

  it.each([
    'https://example.com/x.js',
    '//example.com/x.js',
    '/../other.js',
    '/%2e%2e/other.js',
    '/\\example.com/x.js',
  ])('拒絕外部網址或目錄穿越的腳本來源 %s', (src) => {
    writeFileSync(join(dist, 'index.html'), `${html}<script src="${src}"></script>`);
    expect(() => homeJavaScriptSize(dist)).toThrow('無效的 JavaScript 路徑');
  });

  it.each([
    [entryScript, 'theme-init.js'],
    [themeScript, 'assets/main.js'],
  ])('首頁只引用 %s 時回報缺少 %s', (script, file) => {
    writeFileSync(join(dist, 'index.html'), script);
    expect(() => homeJavaScriptSize(dist)).toThrow(file);
  });

  it('不允許 base 改寫腳本來源', () => {
    writeFileSync(join(dist, 'index.html'), `<base href="https://example.com/">${html}`);
    expect(() => homeJavaScriptSize(dist)).toThrow('base');
  });

  it('無法計入的行內腳本會使檢查失敗', () => {
    writeFileSync(join(dist, 'index.html'), `${html}<script>throw new Error()</script>`);
    expect(() => homeJavaScriptSize(dist)).toThrow('缺少 src');
  });

  it.each(['index.html', home, 'icon'])('建置清單缺少 %s 時失敗', (key) => {
    const incomplete = { ...manifest, [key]: undefined };
    writeFileSync(join(dist, '.vite/manifest.json'), JSON.stringify(incomplete));
    expect(() => homeJavaScriptSize(dist)).toThrow(key);
  });

  it.each(['theme-init.js', 'assets/home.js'])('缺少實際檔案 %s 時失敗', (file) => {
    rmSync(join(dist, file));
    expect(() => homeJavaScriptSize(dist)).toThrow(join(dist, file));
  });

  it('清單有首頁檔案但啟動程式沒有引用時失敗', () => {
    const detached = {
      ...manifest,
      'index.html': { file: 'assets/main.js', dynamicImports: [admin] },
    };
    writeFileSync(join(dist, '.vite/manifest.json'), JSON.stringify(detached));
    expect(() => homeJavaScriptSize(dist)).toThrow(home);
  });

  it.each(['assets/style.css', '../other.js'])(
    '清單指向非 JS 檔或建置目錄外的檔案 %s 時失敗',
    (file) => {
      const invalid = { ...manifest, [home]: { file } };
      writeFileSync(join(dist, '.vite/manifest.json'), JSON.stringify(invalid));
      expect(() => homeJavaScriptSize(dist)).toThrow('無效的 JavaScript 路徑');
    },
  );

  describe('延後載入的套件', () => {
    const purify = 'createPolicy("dompurify")';
    const editor = 'className="ProseMirror"';

    beforeEach(() => {
      writeFileSync(join(dist, 'assets/queries.js'), purify);
      writeFileSync(join(dist, 'assets/editor.js'), editor);
    });

    it('DOMPurify 與 Tiptap 只在首頁以外的檔案時通過', () => {
      expect(() => {
        checkDeferredPackages(dist);
      }).not.toThrow();
    });

    it.each([
      ['DOMPurify', purify, 'assets/main.js'],
      ['DOMPurify', purify, 'assets/icon.js'],
      ['Tiptap', editor, 'assets/home.js'],
      ['Tiptap', editor, 'assets/shared.js'],
    ])('%s 混進首頁時失敗，列出套件與檔案（%s，%s）', (name, code, file) => {
      writeFileSync(join(dist, file), code);
      expect(() => {
        checkDeferredPackages(dist);
      }).toThrow(`首頁的 ${file} 含有 ${name}`);
    });

    it.each([
      ['DOMPurify', 'dompurify', 'assets/queries.js'],
      ['Tiptap', 'ProseMirror', 'assets/editor.js'],
    ])('找不到辨認 %s 用的字串 %s 時失敗，提示更新檢查', (name, marker, file) => {
      writeFileSync(join(dist, file), 'renamed');
      expect(() => {
        checkDeferredPackages(dist);
      }).toThrow(`找不到辨認 ${name} 用的字串「${marker}」，請更新 scripts/check-size.ts`);
    });
  });
});
