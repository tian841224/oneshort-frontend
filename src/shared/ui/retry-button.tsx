import type { UseQueryResult } from '@tanstack/react-query';
import { retryDeadline, useRetrySeconds } from '../api';
import { commonCopy } from '../i18n/common-copy';
import { Button } from './button';
import { useOnline } from './connectivity';

/** 重新讀取的按鈕，被限流時倒數，離線時不能重試。 */
export function RetryButton({
  query,
  onRetry,
}: {
  query: Pick<UseQueryResult, 'error' | 'errorUpdatedAt' | 'isFetching'>;
  onRetry: () => unknown;
}) {
  const online = useOnline();
  const seconds = useRetrySeconds(retryDeadline(query.error, query.errorUpdatedAt));
  return (
    <Button
      variant="secondary"
      disabled={!online || query.isFetching || seconds > 0}
      onClick={() => void onRetry()}
    >
      {seconds ? commonCopy.retryIn(seconds) : commonCopy.retry}
    </Button>
  );
}
