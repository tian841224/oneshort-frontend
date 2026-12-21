import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

export function localConnection(env: NodeJS.ProcessEnv) {
  const cert = env.ONESHORT_LOCAL_TLS_CERT_FILE;
  const key = env.ONESHORT_LOCAL_TLS_KEY_FILE;
  if ((cert || key) && (!cert?.trim() || !key?.trim())) {
    throw new Error('請一起設定 ONESHORT_LOCAL_TLS_CERT_FILE 與 ONESHORT_LOCAL_TLS_KEY_FILE');
  }
  const tls = cert && key ? { cert, key } : undefined;
  return {
    frontend: tls ? 'https://localhost:3000' : 'http://localhost:3000',
    backend: tls ? 'https://localhost:8080' : 'http://localhost:8080',
    websocket: tls ? 'wss://localhost:8080' : 'ws://localhost:8080',
    tls,
  };
}

// 開發伺服器會提供專案下的檔案。連結本身與指向的檔案都必須在專案外。
export function externalTlsFile(file: string) {
  const path = realpathSync(file);
  const root = realpathSync(process.cwd());
  for (const candidate of [resolve(file), path]) {
    const fromRoot = relative(root, candidate);
    if (!isAbsolute(fromRoot) && !fromRoot.startsWith('..' + sep)) {
      throw new Error('請將本機憑證與私鑰放在專案目錄外');
    }
  }
  if (!statSync(path).isFile()) throw new Error('本機憑證與私鑰必須是一般檔案');
  return path;
}
