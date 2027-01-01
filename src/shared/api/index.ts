import { apiBaseUrlFrom, createApiClient } from './client';
import { emitSessionEvent } from './session-events';

/** 全站唯一的 API client；各功能只透過它呼叫後端。 */
export const api = createApiClient({
  baseUrl: apiBaseUrlFrom(import.meta.env),
  emitSession: emitSessionEvent,
});

export {
  asBackgroundWrite,
  asUserAction,
  readStaticFile,
  withoutSessionEvents,
  type ApiClient,
} from './client';
export { ApiError, isRetryable, NetworkError, type ErrorCode, type ProblemField } from './errors';
export { outdateReads, readCurrent, readCurrentItems } from './current-read';
export { keepsIdempotencyKey, useIdempotencyKey, useIntentKey } from './idempotency';
export { errorMessage } from './messages';
export { usePages } from './pages';
export { createQueryClient, restartQueries } from './query-client';
export { canRead, rememberLimit, retryDeadline, useRetryAt, useRetrySeconds } from './retry';
export { useSecretMutation } from './secret-mutation';
export {
  isSessionEventPending,
  notifySessionChanged,
  notifySessionExpired,
  onSessionEvent,
  sessionEventSettled,
  withSessionLock,
  type SessionListener,
  type SessionReason,
} from './session-events';
