// @vitest-environment node
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { externalTlsFile, localConnection } from './local-https.ts';
import { httpsOverlay } from './compose-https.ts';
import app from '../vite.config.ts';

const certVar = 'ONESHORT_LOCAL_TLS_CERT_FILE';
const keyVar = 'ONESHORT_LOCAL_TLS_KEY_FILE';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('本機前後端連線', () => {
  it('完全未指定憑證時維持原本的 HTTP 與 WS', () => {
    expect(localConnection({})).toEqual({
      frontend: 'http://localhost:3000',
      backend: 'http://localhost:8080',
      websocket: 'ws://localhost:8080',
    });
  });

  it.each([
    { [certVar]: 'cert' },
    { [keyVar]: 'key' },
    { [certVar]: '  ', [keyVar]: 'key' },
    { [certVar]: '  ', [keyVar]: '  ' },
  ])('路徑不完整或只有空白時拒絕啟動', (env) => {
    expect(() => localConnection(env)).toThrow('一起設定');
  });

  it('指定本機憑證時，開發與預覽共用 HTTPS，API 與 WebSocket 一起切換', () => {
    const dir = mkdtempSync(join(tmpdir(), 'oneshort-tls-'));
    const cert = join(dir, 'localhost.pem');
    const key = join(dir, 'localhost-$KEY.pem');
    try {
      writeFileSync(cert, 'cert');
      writeFileSync(key, 'key');
      vi.stubEnv(certVar, cert);
      vi.stubEnv(keyVar, key);
      expect(localConnection(process.env)).toMatchObject({
        frontend: 'https://localhost:3000',
        backend: 'https://localhost:8080',
        websocket: 'wss://localhost:8080',
      });
      const dev = app({ command: 'serve', mode: 'development' });
      expect(dev.server.https).toEqual({ cert, key });
      expect(dev.define).toEqual({
        'import.meta.env.VITE_API_BASE_URL': '"https://localhost:8080/api/v3"',
        'import.meta.env.VITE_WS_URL': '"wss://localhost:8080/ws"',
      });
      const preview = app({ command: 'serve', mode: 'production', isPreview: true });
      expect(preview.preview.https).toEqual({ cert, key });
      const web = httpsOverlay(process.env).services.web;
      expect(web.volumes).toEqual([
        {
          type: 'bind',
          source: cert,
          target: web.environment.ONESHORT_LOCAL_TLS_CERT_FILE,
          read_only: true,
          bind: { create_host_path: false },
        },
        {
          type: 'bind',
          source: join(dir, 'localhost-$$KEY.pem'),
          target: web.environment.ONESHORT_LOCAL_TLS_KEY_FILE,
          read_only: true,
          bind: { create_host_path: false },
        },
      ]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it.each([certVar, keyVar])('本機服務拒絕單獨把 %s 放在專案裡', (variable) => {
    const dir = mkdtempSync(join(tmpdir(), 'oneshort-tls-'));
    const external = join(dir, 'external.pem');
    try {
      writeFileSync(external, 'fixture');
      vi.stubEnv(certVar, variable === certVar ? resolve('package.json') : external);
      vi.stubEnv(keyVar, variable === keyVar ? resolve('index.html') : external);
      expect(() => app({ command: 'serve', mode: 'development' })).toThrow('專案目錄外');
      expect(() => httpsOverlay(process.env)).toThrow('專案目錄外');
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('拒絕經由專案內的路徑指向外部私鑰，也拒絕外部路徑指向專案內', () => {
    const dir = mkdtempSync(join(tmpdir(), 'oneshort-tls-'));
    const inside = mkdtempSync(resolve('node_modules', 'oneshort-tls-'));
    try {
      const cert = join(dir, 'localhost.pem');
      writeFileSync(cert, 'fixture');
      symlinkSync(dir, join(inside, 'link'), 'junction');
      symlinkSync(resolve('public'), join(dir, 'link'), 'junction');
      for (const key of [
        join(inside, 'link', 'localhost.pem'),
        join(dir, 'link', 'theme-init.js'),
      ]) {
        expect(() => externalTlsFile(key)).toThrow('專案目錄外');
        expect(() => httpsOverlay({ [certVar]: cert, [keyVar]: key })).toThrow('專案目錄外');
      }
    } finally {
      rmSync(inside, { recursive: true });
      rmSync(dir, { recursive: true });
    }
  });

  it('拒絕將目錄或指向目錄的連結當成憑證或私鑰掛載', () => {
    const dir = mkdtempSync(join(tmpdir(), 'oneshort-tls-'));
    try {
      const file = join(dir, 'cert.pem');
      const link = join(dir, 'link');
      writeFileSync(file, 'fixture');
      const target = mkdtempSync(join(dir, 'target-'));
      symlinkSync(target, link, 'junction');
      for (const folder of [dir, link]) {
        expect(() => externalTlsFile(folder)).toThrow('一般檔案');
        expect(() => httpsOverlay({ [certVar]: file, [keyVar]: folder })).toThrow('一般檔案');
      }
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('Docker HTTPS 沒有設定憑證時不可啟動', () => {
    expect(() => httpsOverlay({})).toThrow('憑證');
  });

  it('正式建置不讀本機憑證', () => {
    vi.stubEnv(certVar, resolve('package.json'));
    vi.stubEnv(keyVar, resolve('index.html'));
    const build = app({ command: 'build', mode: 'production' });
    expect(build.server.https).toBeUndefined();
    expect(build.define).toBeUndefined();
    expect(JSON.stringify(build.preview)).not.toContain('localhost');
  });

  it('檔案不存在時拒絕啟動，不切回 HTTP', () => {
    vi.stubEnv(certVar, resolve('missing-cert'));
    vi.stubEnv(keyVar, resolve('missing-key'));
    expect(() => app({ command: 'serve', mode: 'development' })).toThrow('ENOENT');
  });
});
