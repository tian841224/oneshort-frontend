// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import preview from '../e2e/vite.config.ts';
import config from '../vercel.json' with { type: 'json' };

const productionHost = [{ type: 'host', value: 'oneshort.tian1224.com' }];
const sharedDirectives = {
  'default-src': "'self'",
  'script-src': "'self'",
  'style-src': "'self'",
  'font-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'self'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
};

function directives(value: string) {
  const entries = value
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name = '', ...sources] = part.split(/\s+/);
      return [name, sources.join(' ')] as const;
    });
  const result = Object.fromEntries(entries);
  expect(Object.keys(result)).toHaveLength(entries.length);
  return result;
}

function cspRule(condition: 'has' | 'missing') {
  const rule = config.headers.find((r) => r[condition]);
  const csp = rule?.headers.find((h) => h.key === 'Content-Security-Policy');
  if (!csp) throw new Error(`找不到 ${condition} 的 CSP`);
  const robots = { key: 'X-Robots-Tag', value: 'noindex, nofollow' };
  expect(rule).toEqual({
    source: '/(.*)',
    [condition]: productionHost,
    headers: condition === 'has' ? [csp] : [csp, robots],
  });
  return directives(csp.value);
}

describe('vercel.json 的安全標頭', () => {
  it('所有路徑共用 MIME 與來源政策，另外兩條規則依 Host 區分', () => {
    expect(config.headers).toHaveLength(3);
    expect(config.headers.find((rule) => !rule.has && !rule.missing)).toEqual({
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    });
  });

  it('正式 Host 只放行正式後端且不限制搜尋引擎收錄', () => {
    expect(cspRule('has')).toEqual({
      ...sharedDirectives,
      'connect-src': "'self' https://oneshort-api.tian1224.com wss://oneshort-api.tian1224.com",
      'img-src': "'self' https://oneshort-api.tian1224.com data: blob:",
    });
  });

  it('非正式 Host 只放行 Demo 後端且禁止搜尋引擎收錄', () => {
    expect(cspRule('missing')).toEqual({
      ...sharedDirectives,
      'connect-src':
        "'self' https://oneshort-demo-api.tian1224.com wss://oneshort-demo-api.tian1224.com",
      'img-src': "'self' https://oneshort-demo-api.tian1224.com data: blob:",
    });
  });

  it('正式 vercel.json 不含 localhost', () => {
    expect(JSON.stringify(config)).not.toContain('localhost');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    [undefined, 'http://localhost:8080', 'ws://localhost:8080'],
    ['configured', 'https://localhost:8080', 'wss://localhost:8080'],
  ])('端對端預覽只替換正式 CSP 內的後端來源（%s）', (file, backend, ws) => {
    vi.stubEnv('ONESHORT_LOCAL_TLS_CERT_FILE', file);
    vi.stubEnv('ONESHORT_LOCAL_TLS_KEY_FILE', file);
    const value = preview({ command: 'build', mode: 'production' }).preview.headers[
      'Content-Security-Policy'
    ];
    if (typeof value !== 'string') throw new Error('缺少預覽 CSP');
    expect(directives(value)).toEqual({
      ...cspRule('has'),
      'connect-src': `'self' ${backend} ${ws}`,
      'img-src': `'self' ${backend} data: blob:`,
    });
  });
});
