import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from './errors';
import { errorMessage } from './messages';

describe('errorMessage', () => {
  it('有文案的錯誤碼顯示文案', () => {
    expect(
      errorMessage(
        new ApiError({ status: 403, code: 'ACCESS_MEMBER_REQUIRED', detail: 'member required' }),
      ),
    ).toBe('這個功能需要會員身分');
  });

  it('公會額滿時使用前端文案', () => {
    expect(
      errorMessage(new ApiError({ status: 409, code: 'GUILD_FULL', detail: '公會人數已滿' })),
    ).toBe('公會已額滿。');
  });

  it('功能錯誤碼沒有文案時顯示後端的 detail', () => {
    expect(
      errorMessage(new ApiError({ status: 404, code: 'GUILD_NOT_FOUND', detail: '找不到公會' })),
    ).toBe('找不到公會');
  });

  it('錯誤碼是物件原型上的名稱時不會被當成文案', () => {
    const error = new ApiError({ status: 400, detail: '格式錯誤' });
    Object.assign(error, { code: '__proto__' });

    expect(errorMessage(error)).toBe('格式錯誤');
  });

  it('5xx 沒有錯誤碼時顯示伺服器暫時無法處理', () => {
    expect(errorMessage(new ApiError({ status: 503 }))).toBe('伺服器暫時無法處理，請稍後再試');
  });

  it('網路錯誤顯示無法連線', () => {
    expect(errorMessage(new NetworkError(new TypeError('Failed to fetch')))).toBe(
      '無法連線到伺服器，請確認網路後再試',
    );
  });

  it('其他錯誤顯示通用文案', () => {
    expect(errorMessage(new Error('bug'))).toBe('發生未預期的錯誤，請稍後再試');
    expect(errorMessage(new ApiError({ status: 400 }))).toBe('發生未預期的錯誤，請稍後再試');
  });
});
