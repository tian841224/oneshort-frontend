// @vitest-environment node
import { expect, it } from 'vitest';
import { sessionCookieChecks } from '../e2e/session-cookie.ts';

const pair = 'oneshort_session=test';
const issued = pair + '; Path=/; HttpOnly; Secure; SameSite=Lax';

it('只比對核發與送出的 session cookie，其他 cookie 不影響結果', () => {
  expect(sessionCookieChecks(['other=1', issued], 'other=1; ' + pair)).toEqual({
    issuedSecurely: true,
    sentSameCookie: true,
  });
});

it.each(['; Secure', '; HttpOnly', '; HttpOnly; Path=/Secure'])(
  '核發時缺少保護屬性就失敗（%s）',
  (attributes) => {
    expect(sessionCookieChecks([pair + attributes], pair).issuedSecurely).toBe(false);
  },
);

it.each([null, 'other=test', 'oneshort_session=test2', pair + '; ' + pair])(
  '未送出、值不同或重複的 session 都不能通過',
  (cookie) => {
    expect(sessionCookieChecks([issued], cookie).sentSameCookie).toBe(false);
  },
);

it('未核發或重複核發時無法確認憑證', () => {
  expect(sessionCookieChecks([], null).issuedSecurely).toBe(false);
  expect(sessionCookieChecks([issued, issued], pair).issuedSecurely).toBe(false);
});

it('核發和送出的值同為空字串時仍然無效', () => {
  expect(sessionCookieChecks(['oneshort_session=; Secure; HttpOnly'], 'oneshort_session=')).toEqual(
    {
      issuedSecurely: false,
      sentSameCookie: false,
    },
  );
});
