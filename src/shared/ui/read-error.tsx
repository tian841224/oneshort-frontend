import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage } from '../api';
import { RetryButton } from './retry-button';

/** 說明讀取失敗的原因並提供重試。 */
export function ReadError({
  query,
  onRetry,
}: {
  query: Pick<UseQueryResult, 'error' | 'errorUpdatedAt' | 'isFetching'>;
  onRetry: () => Promise<unknown>;
}) {
  return (
    <div className="mt-3.5 grid justify-items-start gap-3">
      <p role="alert" className="text-md text-danger">
        {errorMessage(query.error)}
      </p>
      <RetryButton query={query} onRetry={onRetry} />
    </div>
  );
}
