import { type APIRequestContext, expect } from '@playwright/test';
import { localConnection } from '../scripts/local-https';

const { frontend, backend } = localConnection(process.env);

/** 以測試專用的路由取得會員身分，不占用建立訪客的 IP 額度。 */
export async function signIn({ request }: { request: APIRequestContext }) {
  const response = await request.post(backend + '/api/v3/dev/sessions', {
    headers: { origin: frontend },
    data: { account_name: crypto.randomUUID().slice(0, 8).toUpperCase(), name: '星野凜' },
  });
  expect(response.status()).toBe(200);
}
