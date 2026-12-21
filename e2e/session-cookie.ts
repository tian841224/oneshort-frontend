// 只回傳布林值，避免測試失敗時把憑證印在斷言的差異中。
export function sessionCookieChecks(setCookies: string[], cookie: string | null) {
  const prefix = 'oneshort_session=';
  const isSession = (value: string) => value.startsWith(prefix);
  const issued = setCookies.filter(isSession);
  const sent = cookie?.split(/;\s*/).filter(isSession) ?? [];
  const [pair = '', ...attributes] = issued[0]?.split(/;\s*/) ?? [];
  const flags = attributes.map((value) => value.toLowerCase());
  const unique = issued.length === 1 && pair.length > prefix.length;
  return {
    issuedSecurely: unique && flags.includes('secure') && flags.includes('httponly'),
    sentSameCookie: unique && sent.length === 1 && sent[0] === pair,
  };
}
