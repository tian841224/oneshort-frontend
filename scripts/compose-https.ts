import { spawnSync } from 'node:child_process';
import { externalTlsFile, localConnection } from './local-https.ts';

export function httpsOverlay(env: NodeJS.ProcessEnv) {
  const { tls } = localConnection(env);
  if (!tls) throw new Error('Docker HTTPS 需要本機憑證與私鑰');

  // 先在主機檢查來源，掛載後容器只看得到 /run 下的路徑。
  const mount = (file: string, target: string) => ({
    type: 'bind',
    source: externalTlsFile(file).replaceAll('$', () => '$$'),
    target,
    read_only: true,
    bind: { create_host_path: false },
  });
  const cert = '/run/oneshort/localhost.pem';
  const key = '/run/oneshort/localhost-key.pem';
  return {
    services: {
      web: {
        environment: { ONESHORT_LOCAL_TLS_CERT_FILE: cert, ONESHORT_LOCAL_TLS_KEY_FILE: key },
        volumes: [mount(tls.cert, cert), mount(tls.key, key)],
      },
    },
  };
}

if (import.meta.main) {
  const result = spawnSync('docker', ['compose', '-f', 'compose.yaml', '-f', '-', 'up', 'web'], {
    input: JSON.stringify(httpsOverlay(process.env)),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
