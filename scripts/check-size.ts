import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Manifest } from 'vite';

const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: { fragment(html: string): DocumentFragment };
};
const homeRoute = 'src/routes/index.tsx?tsr-split=component';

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

export function homeJavaScriptSize(dist: string) {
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

  let total = 0;
  for (const file of files) total += gzipSync(readFileSync(join(dist, file))).byteLength;
  return total;
}

export function sizeReport(bytes: number) {
  return `首頁 JavaScript 經 gzip 後共 ${String(bytes)} 位元組`;
}

export const budgetBytes = 200_000;

export function checkBudget(bytes: number) {
  if (bytes > budgetBytes) {
    throw new Error(`${sizeReport(bytes)}，超過上限 ${String(budgetBytes)} 位元組`);
  }
  return sizeReport(bytes);
}

if (import.meta.main) {
  console.log(checkBudget(homeJavaScriptSize(join(import.meta.dirname, '../dist'))));
}
