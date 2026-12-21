import { createHash } from 'node:crypto';

/** `src/contract/source.json` 的內容：契約快照取自後端 repo 的哪個 commit，以及快照的 SHA-256。 */
export interface ContractSource {
  repository: string;
  ref: string;
  commit: string;
  path: string;
  sha256: string;
}

// 下載位置固定在程式內：source.json 只記錄來源，內容不同就拒絕，不能用它改變下載的 repo 或檔案。
export const BACKEND_REPOSITORY = 'tian841224/oneshort-backend';
export const CONTRACT_PATH = 'api/openapi.json';
// 沒有指定版本時追後端 develop 的最新 commit；source.json 的 ref 只記錄上次用的值，不決定這次下載什麼。
export const DEFAULT_REF = 'develop';

const FULL_COMMIT = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;

export function normalizeLf(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

// Windows 的工作副本可能是 CRLF，一律先轉成 LF 再算，結果才會和 CI 相同。
export function sha256Lf(text: string): string {
  return createHash('sha256').update(normalizeLf(text), 'utf8').digest('hex');
}

// 同步會重新計算 sha256，所以 sync 讀取時允許舊紀錄還沒有這個欄位。
export function parseSource(
  text: string,
  { requireSha256 = true }: { requireSha256?: boolean } = {},
): ContractSource {
  const value: unknown = JSON.parse(text);
  if (typeof value !== 'object' || value === null) {
    throw new Error('source.json 必須是物件');
  }
  const record = value as Record<string, unknown>;
  const field = (name: keyof ContractSource): string => {
    const v = record[name];
    if (typeof v !== 'string' || v === '') {
      throw new Error(`source.json 缺少字串欄位 ${name}`);
    }
    return v;
  };
  const source: ContractSource = {
    repository: field('repository'),
    ref: field('ref'),
    commit: field('commit'),
    path: field('path'),
    sha256: requireSha256 || record.sha256 !== undefined ? field('sha256') : '',
  };
  if (source.repository !== BACKEND_REPOSITORY) {
    throw new Error(`source.json 的 repository 必須是 ${BACKEND_REPOSITORY}：${source.repository}`);
  }
  if (source.path !== CONTRACT_PATH) {
    throw new Error(`source.json 的 path 必須是 ${CONTRACT_PATH}：${source.path}`);
  }
  if (!FULL_COMMIT.test(source.commit)) {
    throw new Error(`source.json 的 commit 必須是 40 碼十六進位：${source.commit}`);
  }
  if ((requireSha256 || source.sha256 !== '') && !SHA256.test(source.sha256)) {
    throw new Error(`source.json 的 sha256 必須是 64 碼十六進位：${source.sha256}`);
  }
  return source;
}

export function formatSource(source: ContractSource): string {
  return `${JSON.stringify(source, null, 2)}\n`;
}

export function rawContractUrl(commit: string) {
  if (!FULL_COMMIT.test(commit)) {
    throw new Error(`commit 必須是 40 碼十六進位：${commit}`);
  }
  return `https://raw.githubusercontent.com/${BACKEND_REPOSITORY}/${commit}/${CONTRACT_PATH}`;
}

/** 以 GitHub API 把分支、tag 或縮寫 commit 解析成完整 commit；後端 repo 公開，不需要權杖。 */
export async function resolveCommit(ref: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const url = `https://api.github.com/repos/${BACKEND_REPOSITORY}/commits/${encodeURIComponent(ref)}`;
  const response = await fetchFn(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (!response.ok) {
    throw new Error(`無法解析後端 ${ref}：GitHub 回應 ${String(response.status)}`);
  }
  const body: unknown = await response.json();
  const sha =
    typeof body === 'object' && body !== null ? (body as Record<string, unknown>).sha : undefined;
  if (typeof sha !== 'string' || !FULL_COMMIT.test(sha)) {
    throw new Error(`GitHub 回傳的 commit 格式不符：${String(sha)}`);
  }
  return sha;
}

export async function downloadContract(
  url: string,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(`下載契約失敗：${url} 回應 ${String(response.status)}`);
  }
  const text = normalizeLf(await response.text());
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || !('openapi' in parsed)) {
    throw new Error('下載的檔案不是 OpenAPI 文件');
  }
  return text;
}

export function verifySnapshot(openapiText: string, source: ContractSource): string | null {
  const actual = sha256Lf(openapiText);
  if (actual === source.sha256) {
    return null;
  }
  return `src/contract/openapi.json 的 SHA-256（${actual}）與 source.json（${source.sha256}）不符：快照不能手改，請執行 pnpm contract:sync`;
}

export function compareGenerated(
  file: string,
  committed: string,
  regenerated: string,
  fixCommand: string,
): string | null {
  if (normalizeLf(committed) === normalizeLf(regenerated)) {
    return null;
  }
  return `${file} 與來源不一致：產生碼不能手改，請執行 ${fixCommand} 後一併提交`;
}

export interface ContractCheckInput {
  source: ContractSource;
  openapiText: string;
  committedTypes: string;
  regeneratedTypes: string;
  committedRouteTree: string;
  regeneratedRouteTree: string;
}

/** pnpm contract:check 的三項檢查；每則錯誤都附上修正指令。 */
export function collectContractErrors(input: ContractCheckInput): string[] {
  return [
    verifySnapshot(input.openapiText, input.source),
    compareGenerated(
      'src/contract/openapi.gen.ts',
      input.committedTypes,
      input.regeneratedTypes,
      'pnpm contract:gen',
    ),
    compareGenerated(
      'src/routeTree.gen.ts',
      input.committedRouteTree,
      input.regeneratedRouteTree,
      'pnpm build',
    ),
  ].filter((error) => error !== null);
}

/** 決定這次同步要解析的 ref，並產生同步後要寫回的來源紀錄。 */
export function syncedSource(source: ContractSource, requestedRef: string | undefined) {
  const ref = requestedRef ?? DEFAULT_REF;
  return {
    ref,
    record: (commit: string, sha256: string): ContractSource => ({
      ...source,
      ref,
      commit,
      sha256,
    }),
  };
}
