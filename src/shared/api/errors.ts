import type { components } from '../../contract/openapi.gen';

export type ErrorCode = components['schemas']['ErrorCode'];
export type ProblemField = components['schemas']['HttpxProblemField'];

interface ApiErrorInit {
  status: number;
  code?: ErrorCode | null;
  detail?: string;
  errors?: ProblemField[];
  requestId?: string | null;
  retryAfterSeconds?: number | null;
  replayed?: boolean;
}

/**
 * 後端非 2xx 回應。業務判斷只看 `code`；`detail` 只在沒有對應文案時顯示，不拿來判斷。
 * 回應不是 problem+json（例如閘道錯誤頁）時 `code` 為 null。
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | null;
  readonly detail: string;
  readonly errors: ProblemField[];
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;
  /** 回應帶 `Idempotent-Replayed: true`：這是同一把 Idempotency-Key 先前請求的結果重放。 */
  readonly replayed: boolean;

  constructor(init: ApiErrorInit) {
    super(`API ${String(init.status)}${init.code ? ` ${init.code}` : ''}`);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code ?? null;
    this.detail = init.detail ?? '';
    this.errors = init.errors ?? [];
    this.requestId = init.requestId ?? null;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
    this.replayed = init.replayed ?? false;
  }
}

/** fetch 本身失敗（離線、DNS、CORS 被擋）。 */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('網路請求失敗', { cause });
    this.name = 'NetworkError';
  }
}

// 契約的 Retry-After 是秒數；HTTP 日期格式或其他值都當成沒有提供。
function parseRetryAfter(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) {
    return null;
  }
  const seconds = Number(value);
  return seconds > 0 ? seconds : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isProblemField(value: unknown): value is ProblemField {
  return isRecord(value) && typeof value.field === 'string' && typeof value.code === 'string';
}

export async function toApiError(response: Response): Promise<ApiError> {
  const status = response.status;
  const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'));
  const replayed = response.headers.get('Idempotent-Replayed') === 'true';
  // 後端錯誤一律是 problem+json；其他格式（閘道、代理的錯誤頁）即使帶 code 也不是後端錯誤碼。
  const contentType = response.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/problem+json')) {
    return new ApiError({ status, retryAfterSeconds, replayed });
  }
  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    return new ApiError({ status, retryAfterSeconds, replayed });
  }
  if (!isRecord(body) || typeof body.code !== 'string') {
    return new ApiError({ status, retryAfterSeconds, replayed });
  }
  return new ApiError({
    status,
    code: body.code as ErrorCode,
    detail: typeof body.detail === 'string' ? body.detail : '',
    errors: Array.isArray(body.errors) ? body.errors.filter(isProblemField) : [],
    requestId: typeof body.request_id === 'string' ? body.request_id : null,
    retryAfterSeconds,
    replayed,
  });
}

/** 只有 5xx 與網路錯誤值得自動重試；4xx 依錯誤碼處理，重試也不會成功。 */
export function isRetryable(error: unknown): boolean {
  if (error instanceof NetworkError) {
    return true;
  }
  return error instanceof ApiError && error.status >= 500;
}
