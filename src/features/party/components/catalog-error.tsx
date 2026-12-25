import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage, retryDeadline, useRetrySeconds } from '../../../shared/api';
import { commonCopy } from '../../../shared/i18n/common-copy';
import { Button } from '../../../shared/ui/button';
import { lobbyCopy } from '../copy';

/** 選項來自遊戲主檔，讀取失敗時說明原因並提供重試。 */
export function CatalogError({ query }: { query: UseQueryResult }) {
  const seconds = useRetrySeconds(retryDeadline(query.error, query.errorUpdatedAt));
  if (!query.isError) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="alert" className="text-sm text-danger">
        {errorMessage(query.error)}
      </p>
      <Button
        variant="secondary"
        disabled={query.isFetching || seconds > 0}
        onClick={() => void query.refetch()}
      >
        {seconds ? commonCopy.retryIn(seconds) : lobbyCopy.reload}
      </Button>
    </div>
  );
}
