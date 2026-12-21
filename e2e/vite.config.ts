import type { ConfigEnv, UserConfig } from 'vite';
import appConfig, { localPolicy } from '../vite.config.ts';

export default function preview(env: ConfigEnv) {
  const app = appConfig(env);
  return {
    ...app,
    preview: {
      ...app.preview,
      headers: { ...app.preview.headers, 'Content-Security-Policy': localPolicy() },
    },
    build: {
      ...app.build,
      outDir: 'node_modules/.cache/oneshort-ui',
      rolldownOptions: {
        input: [
          'index.html',
          'e2e/dialog.html',
          'e2e/catalog.html',
          'e2e/session.html',
          'e2e/guest.html',
        ],
      },
    },
  } satisfies UserConfig;
}
