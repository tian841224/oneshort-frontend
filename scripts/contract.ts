// 契約同步與產生碼一致性檢查。用法：
//   node scripts/contract.ts sync [--commit <sha 或分支>]  下載後端契約、更新 source.json 並產生型別
//   node scripts/contract.ts gen                          依快照重新產生型別
//   node scripts/contract.ts check                        不連網，檢查快照雜湊、型別與路由樹是否一致
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Generator, getConfig } from '@tanstack/router-generator';
import openapiTS, { astToString } from 'openapi-typescript';
import {
  collectContractErrors,
  downloadContract,
  formatSource,
  parseSource,
  rawContractUrl,
  resolveCommit,
  sha256Lf,
  syncedSource,
} from './contract-lib.ts';

const root = path.resolve(import.meta.dirname, '..');
const SOURCE = path.join(root, 'src/contract/source.json');
const SNAPSHOT = path.join(root, 'src/contract/openapi.json');
const TYPES = path.join(root, 'src/contract/openapi.gen.ts');
const ROUTE_TREE = path.join(root, 'src/routeTree.gen.ts');
// 比對用的路由樹寫在同一個目錄，產生的相對 import 才會和正式的路由樹相同；.gitignore 已排除。
const ROUTE_TREE_CHECK = path.join(root, 'src/routeTree.check.gen.ts');

const TYPES_HEADER =
  '// 此檔由 scripts/contract.ts 依 src/contract/openapi.json 產生，禁止手改；更新請執行 pnpm contract:sync 或 pnpm contract:gen。\n\n';

async function generateTypes(openapiText: string): Promise<string> {
  const ast = await openapiTS(openapiText);
  return TYPES_HEADER + astToString(ast);
}

async function generateRouteTree(): Promise<string> {
  const config = getConfig({ generatedRouteTree: ROUTE_TREE_CHECK, disableLogging: true }, root);
  try {
    // writeRouteFiles: false 只產生路由樹，不改動任何路由檔。
    await new Generator({ config, root, writeRouteFiles: false }).run();
    return await readFile(ROUTE_TREE_CHECK, 'utf8');
  } finally {
    await rm(ROUTE_TREE_CHECK, { force: true });
  }
}

async function sync(requestedRef: string | undefined) {
  const source = parseSource(await readFile(SOURCE, 'utf8'), { requireSha256: false });
  const next = syncedSource(source, requestedRef);
  const commit = await resolveCommit(next.ref);
  const openapiText = await downloadContract(rawContractUrl(commit));
  const types = await generateTypes(openapiText);

  await writeFile(SNAPSHOT, openapiText);
  await writeFile(SOURCE, formatSource(next.record(commit, sha256Lf(openapiText))));
  await writeFile(TYPES, types);
  console.log(`已同步後端 ${source.repository}@${commit}`);
}

async function gen() {
  await writeFile(TYPES, await generateTypes(await readFile(SNAPSHOT, 'utf8')));
  console.log('已重新產生 src/contract/openapi.gen.ts');
}

async function check() {
  const source = parseSource(await readFile(SOURCE, 'utf8'));
  const openapiText = await readFile(SNAPSHOT, 'utf8');
  const errors = collectContractErrors({
    source,
    openapiText,
    committedTypes: await readFile(TYPES, 'utf8'),
    regeneratedTypes: await generateTypes(openapiText),
    committedRouteTree: await readFile(ROUTE_TREE, 'utf8'),
    regeneratedRouteTree: await generateRouteTree(),
  });

  if (errors.length > 0) {
    for (const error of errors) {
      console.error(error);
    }
    process.exitCode = 1;
    return;
  }
  console.log(`契約與產生碼一致（後端 ${source.repository}@${source.commit.slice(0, 7)}）`);
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { commit: { type: 'string' } },
});

switch (positionals[0]) {
  case 'sync':
    await sync(values.commit);
    break;
  case 'gen':
    await gen();
    break;
  case 'check':
    await check();
    break;
  default:
    console.error('用法：node scripts/contract.ts <sync|gen|check> [--commit <sha 或分支>]');
    process.exitCode = 1;
}
