import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ApiError } from '../../../shared/api';
import { CloseDialog } from '../components/close-dialog';
import { CloseUnconfirmed } from '../page-queries';
import { useOperation } from './use-operation';

/** 重讀很快完成時，畫面不會先收起房間，視窗仍然掛載著。 */
function Page({ failure }: { failure: Error }) {
  const operation = useOperation<'close'>('leader');
  return (
    <>
      <button
        type="button"
        onClick={() => {
          operation.open('close');
        }}
      >
        開啟
      </button>
      {operation.dialog ? (
        <CloseDialog operation={operation} send={() => Promise.reject(failure)} />
      ) : (
        operation.text && <p role="alert">{operation.text}</p>
      )}
    </>
  );
}

it.each<[string, Error, string]>([
  ['無法確認', new CloseUnconfirmed(), '無法確認房間是否已關閉，請稍後再試。'],
  ['已不是房主', new ApiError({ status: 404, code: 'PARTY_NOT_FOUND' }), '你已不是房主。'],
])('關房後房間重讀得很快時，%s也關閉視窗，在房間頁說明', async (_, failure, text) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page failure={failure} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: '開啟' }));
  fireEvent.click(screen.getByRole('button', { name: '關閉房間' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(screen.getByRole('alert').textContent).toBe(text);
});
