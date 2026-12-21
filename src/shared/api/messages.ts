import {
  ERROR_MESSAGES,
  NETWORK_ERROR_MESSAGE,
  SERVER_ERROR_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from '../i18n/error-messages';
import { ApiError, NetworkError } from './errors';

/** 錯誤要顯示給使用者的文字：先找錯誤碼文案，沒有就用後端的 detail，最後才用通用文案。 */
export function errorMessage(error: unknown): string {
  if (error instanceof NetworkError) {
    return NETWORK_ERROR_MESSAGE;
  }
  if (!(error instanceof ApiError)) {
    return UNKNOWN_ERROR_MESSAGE;
  }
  // 只查對照表自己的鍵，回應裡異常的 code（例如 __proto__）不會查到原型上的屬性。
  const message =
    error.code && Object.hasOwn(ERROR_MESSAGES, error.code)
      ? ERROR_MESSAGES[error.code]
      : undefined;
  if (message) {
    return message;
  }
  if (error.detail) {
    return error.detail;
  }
  return error.status >= 500 ? SERVER_ERROR_MESSAGE : UNKNOWN_ERROR_MESSAGE;
}
