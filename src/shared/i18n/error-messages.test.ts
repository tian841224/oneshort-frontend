import { describe, expect, it } from 'vitest';
import contractText from '../../contract/openapi.json?raw';
import { DETAIL_FALLBACK_CODES, ERROR_MESSAGES } from './error-messages';

// 錯誤碼清單直接讀契約快照，不經過被測的對照表，避免兩邊一起漏掉。
const contract = JSON.parse(contractText) as {
  components: { schemas: { ErrorCode: { enum: string[] } } };
};
const contractCodes = contract.components.schemas.ErrorCode.enum;

describe('錯誤碼文案', () => {
  it('建立訪客時提供角色資料與已登入的對應提示', () => {
    expect(ERROR_MESSAGES.IDENTITY_PROFILE_INVALID).toBe('請確認暱稱、職業和等級');
    expect(ERROR_MESSAGES.IDENTITY_ALREADY_AUTHENTICATED).toBe('你已經登入，請確認目前的身分');
  });

  it('契約的每個錯誤碼不是有文案，就是明確走 detail', () => {
    const covered = new Set([...Object.keys(ERROR_MESSAGES), ...DETAIL_FALLBACK_CODES]);

    expect(contractCodes.filter((code) => !covered.has(code))).toEqual([]);
  });

  it('同一個錯誤碼不會同時有文案又列在 detail 清單', () => {
    const withMessage = new Set(Object.keys(ERROR_MESSAGES));

    expect(DETAIL_FALLBACK_CODES.filter((code) => withMessage.has(code))).toEqual([]);
  });

  it('沒有列出契約以外的錯誤碼', () => {
    const known = new Set(contractCodes);
    const listed = [...Object.keys(ERROR_MESSAGES), ...DETAIL_FALLBACK_CODES];

    expect(listed.filter((code) => !known.has(code))).toEqual([]);
  });

  it('跨功能的錯誤碼都有文案', () => {
    const crossFeature = contractCodes.filter((code) =>
      /^(ACCESS|REQUEST|IDEMPOTENCY|SYSTEM)_/.test(code),
    );

    expect(crossFeature.length).toBeGreaterThan(0);
    expect(crossFeature.filter((code) => !(code in ERROR_MESSAGES))).toEqual([]);
  });
});
