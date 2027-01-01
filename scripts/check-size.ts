import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Manifest } from 'vite';

const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: { fragment(html: string): DocumentFragment };
};
const budget = 200_000;
const homeRoute = 'src/routes/index.tsx?tsr-split=component';
// 建置清單不列出檔案內含哪些套件，改以套件程式碼裡的固定字串辨認。
const deferredPackages = [
  { name: 'DOMPurify', marker: 'dompurify' },
  { name: 'Tiptap', marker: 'ProseMirror' },
];

function scriptPath(file: string) {
  if (!file.endsWith('.js') || file.split('/').some((part) => !/^[\w-][\w.-]*$/.test(part))) {
    throw new Error('無效的 JavaScript 路徑：' + file);
  }
  return file;
}

function indexScripts(dist: string) {
  const html = JSDOM.fragment(readFileSync(join(dist, 'index.html'), 'utf8'));
  if (html.querySelector('base[href]')) throw new Error('無法核對使用 base 的腳本來源');
  const files = new Set<string>();
  html.querySelectorAll('script').forEach((script) => {
    const src = script.getAttribute('src');
    if (!src) throw new Error('index.html 的腳本缺少 src');
    files.add(scriptPath(src.replace(/^\.?\//, '')));
  });
  if (!files.has('theme-init.js')) throw new Error('index.html 缺少 theme-init.js');
  return files;
}

function homeScripts(dist: string) {
  const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8')) as Manifest;
  const files = indexScripts(dist);
  const chunks = new Set(['index.html']);
  for (const key of chunks) {
    const chunk = manifest[key];
    if (!chunk) throw new Error(`建置清單缺少 ${key}`);
    const file = scriptPath(chunk.file);
    if (key === 'index.html' && !files.has(file)) {
      throw new Error(`index.html 缺少啟動檔 ${file}`);
    }
    files.add(file);
    for (const dependency of chunk.imports ?? []) chunks.add(dependency);
    if (chunk.dynamicImports?.includes(homeRoute)) chunks.add(homeRoute);
  }
  if (!chunks.has(homeRoute)) throw new Error(`找不到首頁路由 ${homeRoute} 的引用`);
  return files;
}

export function homeJavaScriptSize(dist: string) {
  let total = 0;
  for (const file of homeScripts(dist))
    total += gzipSync(readFileSync(join(dist, file))).byteLength;
  return total;
}

export function sizeReport(bytes: number) {
  return `首頁 JavaScript 經 gzip 後共 ${String(bytes)} 位元組`;
}

export function checkBudget(bytes: number) {
  if (bytes > budget) {
    throw new Error(`${sizeReport(bytes)}，超過上限 ${String(budget)} 位元組`);
  }
}

export function checkDeferredPackages(dist: string) {
  const home = homeScripts(dist);
  const others = readdirSync(join(dist, 'assets'))
    .map((file) => 'assets/' + file)
    .filter((file) => file.endsWith('.js') && !home.has(file));
  for (const { name, marker } of deferredPackages) {
    const hasMarker = (file: string) => readFileSync(join(dist, file), 'utf8').includes(marker);
    const included = [...home].find(hasMarker);
    if (included) throw new Error(`首頁的 ${included} 含有 ${name}，請改為動態載入`);
    if (!others.some(hasMarker)) {
      throw new Error(
        `建置檔案裡找不到辨認 ${name} 用的字串「${marker}」，請更新 scripts/check-size.ts 的辨認字串，這不代表首頁有問題`,
      );
    }
  }
}

if (import.meta.main) {
  const dist = join(import.meta.dirname, '../dist');
  const bytes = homeJavaScriptSize(dist);
  console.log(sizeReport(bytes));
  checkBudget(bytes);
  checkDeferredPackages(dist);
}
