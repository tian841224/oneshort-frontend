import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage, retryDeadline, useRetrySeconds } from '../api';
import { commonCopy } from '../i18n/common-copy';
import { Button } from './button';

/** 說明讀取失敗的原因並提供重試，被限流時倒數。 */
export function ReadError({
  query: { error, errorUpdatedAt, isFetching },
  onRetry,
}: {
  query: Pick<UseQueryResult, 'error' | 'errorUpdatedAt' | 'isFetching'>;
  onRetry: () => Promise<unknown>;
}) {
  const seconds = useRetrySeconds(retryDeadline(error, errorUpdatedAt));
  return (
    <div className="mt-3.5 grid justify-items-start gap-3">
      <p role="alert" className="text-md text-danger">
        {errorMessage(error)}
      </p>
      <Button
        variant="secondary"
        disabled={isFetching || seconds > 0}
        onClick={() => void onRetry()}
      >
        {seconds ? commonCopy.retryIn(seconds) : commonCopy.retry}
      </Button>
    </div>
  );
}
