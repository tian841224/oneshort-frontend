import { HttpResponse } from 'msw';
import type { components } from '../../contract/openapi.gen';
import type { ErrorCode } from '../../shared/api';

export const base = 'http://localhost:8080/api/v3';
export const profile = { name: '雨音', job_class_id: 0, level: 1 };
export const created: components['schemas']['IdentityGuestSessionResponse'] = {
  account: { id: '01a23ecd-c647-7234-ba54-08e800177607', kind: 'GUEST' },
  character: { ...profile, player_code: null, id: '01a23ecd-c633-7065-999b-7083917dde3e' },
};
export const guest = {
  account: { ...created.account, account_name: null, is_admin: false },
  character: {
    ...created.character,
    icon_version: null,
    updated_at: '2026-12-20T00:00:00Z',
  },
  login_methods: { discord: false, pin: false },
  session: { absolute_expires_at: null, expires_at: '2026-12-24T00:00:00Z' },
} satisfies components['schemas']['IdentityMeResponse'];
export const renamed = {
  ...guest,
  character: { ...guest.character, name: '新暱稱' },
} satisfies components['schemas']['IdentityMeResponse'];
export const otherAccount = {
  ...guest,
  account: { ...guest.account, id: '01a23ecd-d6b0-7a12-8256-2496582960b1' },
} satisfies components['schemas']['IdentityMeResponse'];
export const otherCharacter = {
  ...guest,
  character: { ...guest.character, id: '01a23ecd-f77d-73a1-92aa-2f1968358d0b' },
} satisfies components['schemas']['IdentityMeResponse'];
export const member: components['schemas']['IdentityMeResponse'] = {
  ...guest,
  account: { ...guest.account, kind: 'MEMBER' },
  character: null,
  login_methods: { discord: true, pin: false },
};

export function problem(status: number, code: ErrorCode) {
  const body: components['schemas']['Problem'] = {
    type: 'about:blank',
    title: '測試錯誤',
    status,
    code,
    detail: '',
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

export function pendingResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
