// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface HeaderRule {
  source: string;
  has?: { type: string; value: string }[];
  missing?: { type: string; value: string }[];
  headers: { key: string; value: string }[];
}

const config = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '..', 'vercel.json'), 'utf8'),
) as {
  headers: HeaderRule[];
};

function directives(rule: HeaderRule): Map<string, string> {
  const csp = rule.headers.find((h) => h.key.toLowerCase() === 'content-security-policy');
  if (!csp) {
    throw new Error(`規則 ${rule.source} 沒有 Content-Security-Policy`);
  }
  return new Map(
    csp.value
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...sources] = part.split(/\s+/);
        return [name ?? '', sources.join(' ')] as const;
      }),
  );
}

function cspRule(host: 'production' | 'other'): Map<string, string> {
  const rule = config.headers.find((r) =>
    host === 'production'
      ? r.has?.some((c) => c.type === 'host' && c.value === 'oneshort.tian1224.com')
      : r.missing?.some((c) => c.type === 'host' && c.value === 'oneshort.tian1224.com'),
  );
  if (!rule) {
    throw new Error(`找不到 ${host} Host 的標頭規則`);
  }
  return directives(rule);
}

describe('vercel.json 的 CSP', () => {
  it('正式 Host 的 connect-src 與 img-src 只放行正式後端', () => {
    const csp = cspRule('production');
    expect(csp.get('connect-src')).toBe(
      "'self' https://oneshort-api.tian1224.com wss://oneshort-api.tian1224.com",
    );
    expect(csp.get('img-src')).toBe("'self' https://oneshort-api.tian1224.com data: blob:");
  });

  it('非正式 Host 的 connect-src 與 img-src 只放行 Demo 後端', () => {
    const csp = cspRule('other');
    expect(csp.get('connect-src')).toBe(
      "'self' https://oneshort-demo-api.tian1224.com wss://oneshort-demo-api.tian1224.com",
    );
    expect(csp.get('img-src')).toBe("'self' https://oneshort-demo-api.tian1224.com data: blob:");
  });

  it('正式 vercel.json 不含 localhost', () => {
    expect(readFileSync(resolve(import.meta.dirname, '..', 'vercel.json'), 'utf8')).not.toContain(
      'localhost',
    );
  });
});
