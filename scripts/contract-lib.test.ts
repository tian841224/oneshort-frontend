// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  collectContractErrors,
  syncedSource,
  compareGenerated,
  parseSource,
  rawContractUrl,
  resolveCommit,
  sha256Lf,
  verifySnapshot,
} from './contract-lib.ts';

const commit = '7db6073a5a7c1b2d3e4f5a6b7c8d9e0f1a2b3c4d';
const source = {
  repository: 'tian841224/oneshort-backend',
  ref: 'develop',
  commit,
  path: 'api/openapi.json',
  // "{\"openapi\":\"3.1.0\"}\n" 的 SHA-256，以 `printf '{"openapi":"3.1.0"}\n' | sha256sum` 算出。
  sha256: '7927cf5b451b44fb947646f0e189a8b41ed29b043923cf030c42d00da8a3b072',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe('sha256Lf', () => {
  it('以 LF 換行的內容計算 SHA-256', () => {
    expect(sha256Lf('{"openapi":"3.1.0"}\n')).toBe(source.sha256);
  });

  it('CRLF 與 LF 的內容得到相同的雜湊', () => {
    expect(sha256Lf('{"openapi":"3.1.0"}\r\n')).toBe(source.sha256);
  });
});

describe('verifySnapshot', () => {
  it('快照雜湊與 source.json 相同時沒有錯誤', () => {
    expect(verifySnapshot('{"openapi":"3.1.0"}\n', source)).toBeNull();
  });

  it('快照被手改時回報雜湊不符', () => {
    const error = verifySnapshot('{"openapi":"3.1.1"}\n', source);
    expect(error).toContain('SHA-256');
    expect(error).toContain('pnpm contract:sync');
  });
});

describe('compareGenerated', () => {
  it('內容相同時沒有錯誤', () => {
    expect(compareGenerated('src/contract/openapi.gen.ts', 'a\n', 'a\n', 'pnpm contract:gen')).toBe(
      null,
    );
  });

  it('只差換行符號時視為相同', () => {
    expect(
      compareGenerated('src/contract/openapi.gen.ts', 'a\r\nb\r\n', 'a\nb\n', 'pnpm contract:gen'),
    ).toBeNull();
  });

  it('內容不同時回報檔名與修正指令', () => {
    const error = compareGenerated(
      'src/contract/openapi.gen.ts',
      'a\n',
      'b\n',
      'pnpm contract:gen',
    );
    expect(error).toContain('src/contract/openapi.gen.ts');
    expect(error).toContain('pnpm contract:gen');
  });
});

describe('parseSource', () => {
  it('讀出完整的來源紀錄', () => {
    expect(parseSource(JSON.stringify(source))).toEqual(source);
  });

  it('缺少 sha256 時拒絕', () => {
    const withoutSha: Partial<typeof source> = { ...source };
    delete withoutSha.sha256;
    expect(() => parseSource(JSON.stringify(withoutSha))).toThrow('sha256');
  });

  it('同步前的舊紀錄可以沒有 sha256，讀出時留空', () => {
    const withoutSha: Partial<typeof source> = { ...source };
    delete withoutSha.sha256;
    expect(parseSource(JSON.stringify(withoutSha), { requireSha256: false })).toEqual({
      ...source,
      sha256: '',
    });
  });

  it('commit 不是 40 碼十六進位時拒絕', () => {
    expect(() => parseSource(JSON.stringify({ ...source, commit: 'develop' }))).toThrow('commit');
  });

  it.each([
    ['少一碼', source.sha256.slice(1)],
    ['含十六進位以外的字元', 'g' + source.sha256.slice(1)],
  ])('sha256 %s時拒絕', (_, sha256) => {
    expect(() => parseSource(JSON.stringify({ ...source, sha256 }))).toThrow('64 碼十六進位');
  });

  it('repository 不是本專案的後端 repo 時拒絕', () => {
    expect(() =>
      parseSource(JSON.stringify({ ...source, repository: 'someone/oneshort-backend' })),
    ).toThrow('repository');
  });

  it('path 不是後端的契約檔時拒絕', () => {
    expect(() => parseSource(JSON.stringify({ ...source, path: 'api/other.json' }))).toThrow(
      'path',
    );
  });
});

describe('rawContractUrl', () => {
  it('組出指定 commit 的原始檔網址', () => {
    expect(rawContractUrl(commit)).toBe(
      `https://raw.githubusercontent.com/tian841224/oneshort-backend/${commit}/api/openapi.json`,
    );
  });

  it('commit 不是 40 碼十六進位時拒絕', () => {
    expect(() => rawContractUrl('develop')).toThrow('commit');
  });
});

describe('resolveCommit', () => {
  it('把分支名稱解析成完整 commit', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ sha: commit }));

    await expect(resolveCommit('develop', fetchFn)).resolves.toBe(commit);
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.github.com/repos/tian841224/oneshort-backend/commits/develop',
      expect.anything(),
    );
  });

  it('GitHub 回應失敗時拋出錯誤', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 404));

    await expect(resolveCommit('nope', fetchFn)).rejects.toThrow('404');
  });

  it('回應的 sha 不是完整 commit 時拋出錯誤', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ sha: 'abc' }));

    await expect(resolveCommit('develop', fetchFn)).rejects.toThrow('commit');
  });
});

describe('collectContractErrors', () => {
  const consistent = {
    source,
    openapiText: '{"openapi":"3.1.0"}\n',
    committedTypes: 'types\n',
    regeneratedTypes: 'types\n',
    committedRouteTree: 'routes\n',
    regeneratedRouteTree: 'routes\n',
  };

  it('三項都一致時沒有錯誤', () => {
    expect(collectContractErrors(consistent)).toEqual([]);
  });

  it('型別沒有重新產生時提示 pnpm contract:gen', () => {
    const errors = collectContractErrors({ ...consistent, regeneratedTypes: 'new types\n' });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('src/contract/openapi.gen.ts');
    expect(errors[0]).toContain('pnpm contract:gen');
  });

  it('路由樹與路由檔不一致時提示 pnpm build', () => {
    const errors = collectContractErrors({ ...consistent, regeneratedRouteTree: 'new routes\n' });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('src/routeTree.gen.ts');
    expect(errors[0]).toContain('pnpm build');
  });

  it('快照被手改時與其他錯誤一起回報', () => {
    const errors = collectContractErrors({
      ...consistent,
      openapiText: '{"openapi":"3.1.1"}\n',
      regeneratedTypes: 'new types\n',
    });
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('pnpm contract:sync');
  });
});

describe('syncedSource', () => {
  const sha256 = 'a'.repeat(64);
  const newCommit = 'b'.repeat(40);

  it('沒有指定版本時以 develop 解析，不沿用 source.json 的 ref', () => {
    const result = syncedSource({ ...source, ref: 'feature-x' }, undefined);
    expect(result.ref).toBe('develop');
    expect(result.record(newCommit, sha256)).toEqual({
      ...source,
      ref: 'develop',
      commit: newCommit,
      sha256,
    });
  });

  it('指定 commit 時以它解析，並寫回同一個值', () => {
    const result = syncedSource(source, '7db6073');
    expect(result.ref).toBe('7db6073');
    expect(result.record(newCommit, sha256).ref).toBe('7db6073');
  });
});
