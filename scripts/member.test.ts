// @vitest-environment node
import { setTimeout as delay } from 'node:timers/promises';
import { beforeEach, expect, it, vi } from 'vitest';
import { signIn } from '../e2e/member.ts';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
});

function session(seconds: string | undefined, secondStatus = 200, firstStatus = 429) {
  const response = (status: number) => ({
    status: () => status,
    headers: () => ({ 'retry-after': seconds }),
  });
  const post = vi
    .fn()
    .mockResolvedValueOnce(response(firstStatus))
    .mockResolvedValue(response(secondStatus));
  const run = () => signIn({ request: { post } });
  return { post, run };
}

it.each(['1', '3'])('測試會員等待 %s 秒後用相同資料重試一次', async (seconds) => {
  const { post, run } = session(seconds);
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  vi.mocked(delay).mockReturnValueOnce(waiting);
  const result = run();
  await vi.waitFor(() => {
    expect(delay).toHaveBeenCalledOnce();
  });
  expect(post).toHaveBeenCalledOnce();
  finish();
  await result;
  expect(delay).toHaveBeenCalledExactlyOnceWith(Number(seconds) * 1000);
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
});

it('測試會員首次收到 503 時，即使有合法等待秒數也立即失敗', async () => {
  const { post, run } = session('1', 200, 503);
  await expect(run()).rejects.toThrow();
  expect(delay).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledOnce();
});

it.each([undefined, '0', '4', '0.5', '1e0'])(
  '測試會員收到不合法等待時間 %s 就失敗',
  async (seconds) => {
    const { post, run } = session(seconds);
    await expect(run()).rejects.toThrow();
    expect(delay).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledOnce();
  },
);

it('測試會員再次被限流時不再等待或重送', async () => {
  const { post, run } = session('1', 429);
  await expect(run()).rejects.toThrow();
  expect(delay).toHaveBeenCalledOnce();
  expect(post).toHaveBeenCalledTimes(2);
});
